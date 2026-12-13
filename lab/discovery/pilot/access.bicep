targetScope = 'resourceGroup'

param activate bool = false
param region string
@minLength(8)
@maxLength(16)
param run string
@allowed(['target', 'evaluator'])
param plane string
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
var group = '${prefix}-${plane}'
var other = '${prefix}-${plane == 'target' ? 'evaluator' : 'target'}'
var enabled = activate && resourceGroup().name =~ group && resourceGroup().location =~ region && resourceGroup().tags.?run == run && resourceGroup().tags.?plane == plane && length(union(servicePorts, servicePorts)) == 2 && !empty(probePorts)

resource target 'Microsoft.Network/virtualNetworks/subnets@2024-05-01' existing = {
  name: '${prefix}-target/nodes'
  scope: resourceGroup('${prefix}-target')
}

resource evaluator 'Microsoft.Network/virtualNetworks/subnets@2024-05-01' existing = {
  name: '${prefix}-evaluator/nodes'
  scope: resourceGroup('${prefix}-evaluator')
}

resource vnet 'Microsoft.Network/virtualNetworks@2024-05-01' existing = {
  name: group
}

resource filter 'Microsoft.Network/networkSecurityGroups@2024-05-01' existing = {
  name: '${group}-inbound'
}

@onlyIfNotExists()
resource link 'Microsoft.Network/virtualNetworks/virtualNetworkPeerings@2024-05-01' = if (enabled) {
  parent: vnet
  name: other
  properties: {
    remoteVirtualNetwork: { id: resourceId(other, 'Microsoft.Network/virtualNetworks', other) }
    allowVirtualNetworkAccess: true
    allowForwardedTraffic: false
    allowGatewayTransit: false
    useRemoteGateways: false
  }
}

@onlyIfNotExists()
resource probes 'Microsoft.Network/networkSecurityGroups/securityRules@2024-05-01' = if (enabled && plane == 'target') {
  parent: filter
  name: 'health-probes'
  properties: {
    priority: 120
    direction: 'Inbound'
    access: 'Allow'
    protocol: 'Tcp'
    sourceAddressPrefix: 'AzureLoadBalancer'
    destinationAddressPrefix: target.properties.addressPrefix
    sourcePortRange: '*'
    destinationPortRanges: [for p in probePorts: string(p)]
  }
}

@onlyIfNotExists()
resource evaluation 'Microsoft.Network/networkSecurityGroups/securityRules@2024-05-01' = if (enabled && plane == 'target') {
  parent: filter
  name: 'evaluator-only'
  properties: {
    priority: 110
    direction: 'Inbound'
    access: 'Allow'
    protocol: 'Tcp'
    sourceAddressPrefix: evaluator.properties.addressPrefix
    destinationAddressPrefix: target.properties.addressPrefix
    sourcePortRange: '*'
    destinationPortRanges: [for p in servicePorts: string(p)]
  }
  dependsOn: [probes]
}
