targetScope = 'subscription'

param activate bool = false
@allowed(['off', 'groups', 'networks', 'monitor', 'access'])
param step string = 'off'
@minLength(8)
@maxLength(16)
param run string
param region string
param zone string
param kubernetesVersion string
param createWatcher bool = false

@sealed()
type capacity = {
  sku: string
  @minValue(1)
  count: int
}

@sealed()
type profile = {
  target: capacity?
  observer: capacity
  evaluator: capacity?
}

param pools profile
@minValue(1)
@maxValue(247)
param firstBlock int
param monitoring object = {}
@minValue(1)
@maxValue(65535)
type tcpPort = int
@minValue(30000)
@maxValue(32767)
type nodePort = int
@maxLength(2)
param servicePorts nodePort[] = []
@maxLength(2)
param probePorts tcpPort[] = []

var prefix = 'sattle-${run}'
var planes = ['target', 'observer', 'evaluator']
var scopes = concat(planes, ['monitor'])
var enabled = activate && !empty(region) && !empty(zone) && !empty(kubernetesVersion)

@onlyIfNotExists()
resource groups 'Microsoft.Resources/resourceGroups@2024-03-01' = [for plane in scopes: if (enabled && step == 'groups') {
  name: '${prefix}-${plane}'
  location: region
  tags: { run: run, plane: plane }
}]

module planeResources 'plane.bicep' = [for (plane, i) in planes: if (enabled && step == 'networks') {
  scope: resourceGroup('${prefix}-${plane}')
  name: '${prefix}-${plane}-network'
  params: {
    activate: enabled
    run: run
    region: region
    zone: zone
    kubernetesVersion: kubernetesVersion
    plane: plane
    capacity: pools[?plane]
    block: firstBlock + 3 * i
    createWatcher: createWatcher && plane == 'target'
  }
}]

module monitoringResources 'monitor.bicep' = if (enabled && step == 'monitor' && !empty(monitoring)) {
  scope: resourceGroup('${prefix}-monitor')
  name: '${prefix}-monitor'
  params: {
    activate: enabled
    run: run
    region: region
    configuration: monitoring
    createWatcher: createWatcher
  }
}

module evaluatorPath 'access.bicep' = [for plane in ['target', 'evaluator']: if (enabled && step == 'access' && !empty(pools.?target) && !empty(pools.?evaluator) && length(union(servicePorts, servicePorts)) == 2 && !empty(probePorts)) {
  scope: resourceGroup('${prefix}-${plane}')
  name: '${prefix}-${plane}-access'
  params: {
    activate: enabled
    run: run
    region: region
    plane: plane
    servicePorts: servicePorts
    probePorts: probePorts
  }
}]

output workspaceId string = enabled && step == 'monitor' && !empty(monitoring) ? monitoringResources!.outputs.workspaceId : ''
output readerClientId string = enabled && step == 'monitor' && !empty(monitoring) ? monitoringResources!.outputs.readerClientId : ''
output readerPrincipalId string = enabled && step == 'monitor' && !empty(monitoring) ? monitoringResources!.outputs.readerPrincipalId : ''
