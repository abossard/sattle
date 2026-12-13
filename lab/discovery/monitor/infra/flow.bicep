targetScope = 'resourceGroup'

param activate bool = false
@minLength(8)
@maxLength(16)
param run string
param region string
param watcherName string
param storageGroup string
param targetGroup string
param virtualNetwork string
@minValue(1)
@maxValue(365)
param flowDays int

resource watcher 'Microsoft.Network/networkWatchers@2024-05-01' existing = {
  name: watcherName
}

resource target 'Microsoft.Network/virtualNetworks@2024-05-01' existing = {
  name: virtualNetwork
  scope: resourceGroup(targetGroup)
}

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' existing = {
  name: 'sattle${run}'
  scope: resourceGroup(storageGroup)
}

resource recording 'Microsoft.Network/networkWatchers/flowLogs@2024-10-01' = if (activate && storageGroup !~ targetGroup) {
  parent: watcher
  name: 'sattle-${run}'
  location: region
  tags: { run: run }
  properties: {
    targetResourceId: target.id
    storageId: storage.id
    enabled: true
    retentionPolicy: { days: flowDays, enabled: true }
    format: { type: 'JSON', version: 2 }
  }
}
