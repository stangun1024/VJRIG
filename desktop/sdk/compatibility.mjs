export const legacyDefaults={ui:'compact',mixer:'mixer'}
// The original API 1 paired-grid writer also handles workspaces without channels.
export const saveLegacyGrid=(graph,patch)=>({...graph,matrixSix:{...graph.matrixSix,...patch}})
export const legacyMode=graph=>graph.matrixSix?.ab?'A/B 合成':'全段合成'

// API 1 introduced node routing before per-input controls. An older node
// workspace still uses deck strips until its first successful conversion.
export const usesMixNodes=video=>!!video?.mixNodes
export const usesLocalInputs=video=>!!video?.localInputs
export const needsInputMigration=graph=>usesMixNodes(graph.video)&&!usesLocalInputs(graph.video)&&!!graph.matrixSix?.rows
