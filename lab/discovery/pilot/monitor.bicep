targetScope = 'resourceGroup'

param activate bool = false
@minLength(8)
@maxLength(16)
param run string
param region string
param configuration object
param createWatcher bool = false

var prefix = 'sattle-${run}'
var target = '${prefix}-target'
var observer = '${prefix}-observer'
var group = '${prefix}-monitor'
var enabled = activate && resourceGroup().name =~ group && resourceGroup().location =~ region && resourceGroup().tags.?run == run && resourceGroup().tags.?plane == 'monitor'

module sinks '../monitor/infra/main.bicep' = if (enabled) {
  name: '${prefix}-observations'
  params: {
    activate: enabled
    run: run
    region: region
    targetGroup: target
    observerGroup: group
    networkGroup: observer
    observerNetwork: observer
    subnet: 'endpoints'
    dnsGroup: observer
    collectorCluster: { group: observer, name: observer }
    workspaceDays: configuration.workspaceDays
    dailyQuotaGb: configuration.dailyQuotaGb
    settings: configuration.settings
    flowEnabled: createWatcher && configuration.flowEnabled
    watcherName: '${prefix}-watcher'
    watcherGroup: target
    virtualNetwork: target
    flowDays: configuration.?flowDays ?? 1
  }
}

output workspaceId string = enabled ? sinks!.outputs.workspaceId : ''
output readerClientId string = enabled ? sinks!.outputs.readerClientId : ''
output readerPrincipalId string = enabled ? sinks!.outputs.readerPrincipalId : ''
