@minLength(8)
@maxLength(16)
param run string
@minLength(1)
param observerClusterGroup string
@minLength(1)
param observerClusterName string
param privateSubnetId string
param privateDnsZoneId string

var observer = 'sattle-${run}'
var receiver = 'a638d3c7-ab3a-418d-83e6-5f17a39d4fde'
var tags = { run: run }

resource ns 'Microsoft.EventHub/namespaces@2024-01-01' = {
  name: '${observer}-${uniqueString(resourceGroup().id)}'
  location: resourceGroup().location
  tags: tags
  sku: { name: 'Standard', tier: 'Standard', capacity: 1 }
  properties: {
    disableLocalAuth: true
    minimumTlsVersion: '1.2'
    publicNetworkAccess: 'Disabled'
    isAutoInflateEnabled: false
  }
}

resource rules 'Microsoft.EventHub/namespaces/networkRuleSets@2024-01-01' = {
  parent: ns
  name: 'default'
  properties: {
    defaultAction: 'Deny'
    publicNetworkAccess: 'Disabled'
    trustedServiceAccessEnabled: true
  }
}

resource hub 'Microsoft.EventHub/namespaces/eventhubs@2024-01-01' = {
  parent: ns
  name: 'metrics'
  properties: {
    partitionCount: 1
    retentionDescription: { cleanupPolicy: 'Delete', retentionTimeInHours: 24 }
  }
}

resource consumers 'Microsoft.EventHub/namespaces/eventhubs/consumergroups@2024-01-01' = {
  parent: hub
  name: 'sattle-collector'
}

resource identity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: observer
  location: resourceGroup().location
  tags: tags
}

resource issuer 'Microsoft.ContainerService/managedClusters@2025-05-01' existing = {
  name: observerClusterName
  scope: resourceGroup(observerClusterGroup)
}

resource trust 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = {
  parent: identity
  name: 'collector'
  properties: {
    issuer: issuer.properties.oidcIssuerProfile.issuerURL
    audiences: ['api://AzureADTokenExchange']
    subject: 'system:serviceaccount:${observer}:collector'
  }
}

resource access 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: hub
  name: guid(hub.id, identity.id, receiver)
  properties: {
    principalId: identity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', receiver)
  }
}

resource endpoint 'Microsoft.Network/privateEndpoints@2024-05-01' = {
  name: '${observer}-metrics'
  location: resourceGroup().location
  tags: tags
  properties: {
    subnet: { id: privateSubnetId }
    privateLinkServiceConnections: [
      {
        name: 'metrics'
        properties: { privateLinkServiceId: ns.id, groupIds: ['namespace'] }
      }
    ]
  }
}

resource zone 'Microsoft.Network/privateEndpoints/privateDnsZoneGroups@2024-05-01' = {
  parent: endpoint
  name: 'default'
  properties: {
    privateDnsZoneConfigs: [{ name: 'metrics', properties: { privateDnsZoneId: privateDnsZoneId } }]
  }
}

output namespaceName string = ns.name
output clientId string = identity.properties.clientId
output ruleId string = '${ns.id}/authorizationRules/RootManageSharedAccessKey'
