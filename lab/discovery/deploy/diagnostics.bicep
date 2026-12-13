@minLength(6)
@maxLength(16)
param run string
param targetCluster string
param ruleId string

resource aks 'Microsoft.ContainerService/managedClusters@2024-05-01' existing = {
  name: targetCluster
}

resource metrics 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  name: 'sattle-${run}'
  scope: aks
  properties: {
    eventHubName: 'metrics'
    eventHubAuthorizationRuleId: ruleId
    metrics: [
      {
        category: 'AllMetrics'
        enabled: true
      }
    ]
  }
}

output settingId string = metrics.id
