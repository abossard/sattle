targetScope = 'resourceGroup'

param activate bool = false
@minLength(8)
@maxLength(16)
param run string
param observerGroup string
param targetGroup string
param region string
param networkGroup string
param observerNetwork string
param subnet string
param dnsGroup string
@minValue(30)
@maxValue(730)
param workspaceDays int
@minValue(1)
param dailyQuotaGb int

@sealed()
type observerCluster = {
  @minLength(1)
  group: string
  @minLength(1)
  name: string
}
param collectorCluster observerCluster?

type setting = {
  path: string
  logs: string[]
  metrics: string[]
}

@maxLength(800)
param settings setting[] = []
param flowEnabled bool = false
param watcherGroup string = ''
param watcherName string = ''
param virtualNetwork string = ''
@minValue(1)
@maxValue(365)
param flowDays int = 1

var prefix = 'sattle-${run}'
var permitted = activate && resourceGroup().name =~ observerGroup && observerGroup !~ targetGroup && networkGroup !~ targetGroup
var flows = permitted && flowEnabled && !empty(virtualNetwork) && !empty(watcherGroup) && !empty(watcherName)
var linkSubnet = resourceId(networkGroup, 'Microsoft.Network/virtualNetworks/subnets', observerNetwork, subnet)
var zones = [
  'privatelink.monitor.azure.com'
  'privatelink.oms.opinsights.azure.com'
  'privatelink.ods.opinsights.azure.com'
  'privatelink.agentsvc.azure-automation.net'
  'privatelink.blob.${environment().suffixes.storage}'
]
var logReader = '3b03c2da-16b3-4a49-8834-0f8130efdd3b'
var blobReader = '2a2b9908-6ea1-4ae2-8e65-a410df84e7d1'

resource reader 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = if (permitted) {
  name: '${prefix}-reader'
  location: region
  tags: { run: run }
}

resource issuer 'Microsoft.ContainerService/managedClusters@2025-05-01' existing = if (permitted && collectorCluster != null) {
  name: collectorCluster.?name ?? prefix
  scope: resourceGroup(collectorCluster.?group ?? networkGroup)
}

@onlyIfNotExists()
resource federation 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = if (permitted && collectorCluster != null) {
  parent: reader
  name: 'collector'
  properties: {
    issuer: issuer!.properties.oidcIssuerProfile.issuerURL
    audiences: ['api://AzureADTokenExchange']
    subject: 'system:serviceaccount:${prefix}:collector'
  }
}

resource workspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' = if (permitted) {
  name: prefix
  location: region
  tags: { run: run }
  properties: {
    sku: { name: 'PerGB2018' }
    retentionInDays: workspaceDays
    workspaceCapping: { dailyQuotaGb: dailyQuotaGb }
    publicNetworkAccessForIngestion: 'Disabled'
    publicNetworkAccessForQuery: 'Disabled'
    features: {
      disableLocalAuth: true
      enableLogAccessUsingOnlyResourcePermissions: false
    }
  }
}

resource readLogs 'Microsoft.Authorization/roleAssignments@2022-04-01' = if (permitted) {
  scope: workspace
  name: guid(workspace.id, reader.id, logReader)
  properties: {
    principalId: reader!.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', logReader)
  }
}

resource monitor 'Microsoft.Insights/privateLinkScopes@2023-06-01-preview' = if (permitted) {
  name: prefix
  location: 'global'
  tags: { run: run }
  properties: {
    accessModeSettings: {
      ingestionAccessMode: 'PrivateOnly'
      queryAccessMode: 'PrivateOnly'
      exclusions: []
    }
  }
}

resource linked 'Microsoft.Insights/privateLinkScopes/scopedResources@2023-06-01-preview' = if (permitted) {
  parent: monitor
  name: 'workspace'
  properties: { linkedResourceId: workspace.id }
}

resource monitorEndpoint 'Microsoft.Network/privateEndpoints@2024-05-01' = if (permitted) {
  name: '${prefix}-monitor'
  location: region
  tags: { run: run }
  properties: {
    subnet: { id: linkSubnet }
    privateLinkServiceConnections: [
      {
        name: 'monitor'
        properties: { privateLinkServiceId: monitor.id, groupIds: ['azuremonitor'] }
      }
    ]
  }
  dependsOn: [linked]
}

resource monitorZones 'Microsoft.Network/privateEndpoints/privateDnsZoneGroups@2024-05-01' = if (permitted) {
  name: 'default'
  parent: monitorEndpoint
  properties: {
    privateDnsZoneConfigs: [for zone in zones: {
      name: replace(zone, '.', '-')
      properties: { privateDnsZoneId: resourceId(dnsGroup, 'Microsoft.Network/privateDnsZones', zone) }
    }]
  }
}

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = if (flows) {
  name: 'sattle${run}'
  location: region
  tags: { run: run }
  kind: 'StorageV2'
  sku: { name: 'Standard_LRS' }
  properties: {
    minimumTlsVersion: 'TLS1_2'
    allowBlobPublicAccess: false
    supportsHttpsTrafficOnly: true
    allowSharedKeyAccess: false
    publicNetworkAccess: 'Disabled'
    networkAcls: { defaultAction: 'Deny', bypass: 'AzureServices' }
  }
}

resource readFlows 'Microsoft.Authorization/roleAssignments@2022-04-01' = if (flows) {
  scope: storage
  name: guid(storage.id, reader.id, blobReader)
  properties: {
    principalId: reader!.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', blobReader)
  }
}

resource blobEndpoint 'Microsoft.Network/privateEndpoints@2024-05-01' = if (flows) {
  name: '${prefix}-flows'
  location: region
  tags: { run: run }
  properties: {
    subnet: { id: linkSubnet }
    privateLinkServiceConnections: [
      {
        name: 'blob'
        properties: { privateLinkServiceId: storage.id, groupIds: ['blob'] }
      }
    ]
  }
}

resource blobZone 'Microsoft.Network/privateEndpoints/privateDnsZoneGroups@2024-05-01' = if (flows) {
  name: 'default'
  parent: blobEndpoint
  properties: {
    privateDnsZoneConfigs: [
      {
        name: 'blob'
        properties: { privateDnsZoneId: resourceId(dnsGroup, 'Microsoft.Network/privateDnsZones', 'privatelink.blob.${environment().suffixes.storage}') }
      }
    ]
  }
}

module flow 'flow.bicep' = if (flows) {
  name: '${prefix}-flow'
  scope: resourceGroup(watcherGroup)
  params: {
    activate: flows
    run: run
    region: region
    watcherName: watcherName
    storageGroup: observerGroup
    targetGroup: targetGroup
    virtualNetwork: virtualNetwork
    flowDays: flowDays
  }
  dependsOn: [blobZone, readFlows]
}

module diagnostics 'setting.json' = [for (choice, i) in settings: if (permitted && (!empty(choice.logs) || !empty(choice.metrics))) {
  name: '${prefix}-diagnostic-${i}'
  scope: resourceGroup(targetGroup)
  params: {
    activate: permitted
    run: run
    path: choice.path
    logs: choice.logs
    metrics: choice.metrics
    workspaceGroup: observerGroup
  }
  dependsOn: [monitorZones, readLogs]
}]

output workspaceId string = permitted ? workspace!.properties.customerId : ''
output readerClientId string = permitted ? reader!.properties.clientId : ''
output readerPrincipalId string = permitted ? reader!.properties.principalId : ''
