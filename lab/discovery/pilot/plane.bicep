targetScope = 'resourceGroup'

param activate bool = false
@minLength(8)
@maxLength(16)
param run string
param region string
param zone string
param kubernetesVersion string
@allowed(['target', 'observer', 'evaluator'])
param plane string
@minValue(1)
@maxValue(253)
param block int
param capacity object?
param createWatcher bool = false

var prefix = 'sattle-${run}'
var group = '${prefix}-${plane}'
var approved = activate && resourceGroup().name =~ group && resourceGroup().location =~ region && resourceGroup().tags.?run == run && resourceGroup().tags.?plane == plane
var observer = plane == 'observer'
var cluster = approved && !empty(capacity)
var nodes = '10.${block}.0.0/20'
var pods = '10.${block + 1}.0.0/16'
var tags = { run: run, plane: plane }
var networkContributor = '4d97b98b-1d4f-4787-a291-c67834d212e7'

@onlyIfNotExists()
resource watcher 'Microsoft.Network/networkWatchers@2024-05-01' = if (approved && plane == 'target' && createWatcher) {
  name: '${prefix}-watcher'
  location: region
  tags: tags
}

@onlyIfNotExists()
resource address 'Microsoft.Network/publicIPAddresses@2024-05-01' = if (cluster) {
  name: '${group}-egress'
  location: region
  tags: tags
  sku: { name: 'Standard' }
  properties: { publicIPAllocationMethod: 'Static', publicIPAddressVersion: 'IPv4' }
}

@onlyIfNotExists()
resource outbound 'Microsoft.Network/natGateways@2024-05-01' = if (cluster) {
  name: '${group}-egress'
  location: region
  tags: tags
  sku: { name: 'Standard' }
  properties: { publicIpAddresses: [{ id: address.id }] }
}

@onlyIfNotExists()
resource filter 'Microsoft.Network/networkSecurityGroups@2024-05-01' = if (approved) {
  name: '${group}-inbound'
  location: region
  tags: tags
  properties: {
    securityRules: [
      {
        name: 'cluster-internal'
        properties: {
          priority: 100
          direction: 'Inbound'
          access: 'Allow'
          protocol: '*'
          sourceAddressPrefixes: [nodes, pods]
          destinationAddressPrefixes: [nodes, pods]
          sourcePortRange: '*'
          destinationPortRange: '*'
        }
      }
      {
        name: 'deny-other-ingress'
        properties: {
          priority: 300
          direction: 'Inbound'
          access: 'Deny'
          protocol: '*'
          sourceAddressPrefix: '*'
          destinationAddressPrefix: '*'
          sourcePortRange: '*'
          destinationPortRange: '*'
        }
      }
    ]
  }
}

@onlyIfNotExists()
resource vnet 'Microsoft.Network/virtualNetworks@2024-05-01' = if (approved) {
  name: group
  location: region
  tags: tags
  properties: {
    addressSpace: { addressPrefixes: ['10.${block}.0.0/16'] }
    subnets: concat([
      {
        name: 'nodes'
        properties: {
          addressPrefix: nodes
          defaultOutboundAccess: false
          networkSecurityGroup: { id: filter.id }
          natGateway: cluster ? { id: outbound.id } : null
        }
      }
    ], observer ? [
      {
        name: 'endpoints'
        properties: {
          addressPrefix: '10.${block}.16.0/24'
          defaultOutboundAccess: false
          privateEndpointNetworkPolicies: 'Disabled'
        }
      }
    ] : [])
  }
  dependsOn: [watcher]
}

@onlyIfNotExists()
resource identity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = if (cluster) {
  name: '${group}-control'
  location: region
  tags: tags
}

@onlyIfNotExists()
resource access 'Microsoft.Authorization/roleAssignments@2022-04-01' = if (cluster) {
  name: guid(vnet.id, identity.id, networkContributor)
  scope: vnet
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', networkContributor)
    principalId: identity!.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

@onlyIfNotExists()
resource aks 'Microsoft.ContainerService/managedClusters@2025-05-01' = if (cluster) {
  name: group
  location: region
  tags: tags
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${identity.id}': {} }
  }
  properties: {
    dnsPrefix: group
    nodeResourceGroup: '${group}-nodes'
    kubernetesVersion: kubernetesVersion
    enableRBAC: true
    disableLocalAccounts: true
    aadProfile: { managed: true, enableAzureRBAC: true }
    apiServerAccessProfile: {
      enablePrivateCluster: true
      enablePrivateClusterPublicFQDN: false
      privateDNSZone: 'system'
    }
    oidcIssuerProfile: { enabled: observer }
    securityProfile: { workloadIdentity: { enabled: observer } }
    networkProfile: {
      networkPlugin: 'azure'
      networkPluginMode: 'overlay'
      networkDataplane: 'cilium'
      networkPolicy: 'cilium'
      podCidr: pods
      serviceCidr: '10.${block + 2}.0.0/16'
      dnsServiceIP: '10.${block + 2}.0.10'
      loadBalancerSku: 'standard'
      outboundType: 'userAssignedNATGateway'
    }
    agentPoolProfiles: [
      {
        name: 'system'
        type: 'VirtualMachineScaleSets'
        mode: 'System'
        osType: 'Linux'
        vmSize: capacity!.sku
        count: capacity!.count
        availabilityZones: [zone]
        enableNodePublicIP: false
        enableAutoScaling: false
        vnetSubnetID: resourceId('Microsoft.Network/virtualNetworks/subnets', group, 'nodes')
      }
    ]
  }
  dependsOn: [access]
}

var dns = [
  'privatelink.monitor.azure.com'
  'privatelink.oms.opinsights.azure.com'
  'privatelink.ods.opinsights.azure.com'
  'privatelink.agentsvc.azure-automation.net'
  'privatelink.blob.${environment().suffixes.storage}'
]
@onlyIfNotExists()
resource zones 'Microsoft.Network/privateDnsZones@2020-06-01' = [for name in dns: if (approved && observer) {
  name: name
  location: 'global'
  tags: tags
}]

@onlyIfNotExists()
resource links 'Microsoft.Network/privateDnsZones/virtualNetworkLinks@2020-06-01' = [for (name, i) in dns: if (approved && observer) {
  parent: zones[i]
  name: group
  location: 'global'
  tags: tags
  properties: { virtualNetwork: { id: vnet.id }, registrationEnabled: false }
}]
