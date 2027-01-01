export {layerModel as channelModel} from './layer-model.mjs'
import {compositor} from './sdk.mjs'
export const activate=sdk=>compositor(sdk,true)
