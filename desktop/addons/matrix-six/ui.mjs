import {fixedLayout} from './fixed.mjs'
import {matrixLayout} from './layout.mjs'
import {present} from './presenter.mjs'

export function changesOutput(graph,options,deck){
 return options.layerCount!==undefined&&options.layerCount!==graph.inputs.length&&
  Object.values(deck).some(a=>a.id)
}

export function releaseGraph(graph){
 if(graph.channels)return graph
 const {previous,...saved}=graph.matrixSix??{}
 const original=previous?.decks??graph.decks
 const keep=graph.layers.some(l=>l.settings.deck&&!original.includes(l.settings.deck))
 return {...graph,matrixSix:saved,decks:keep?graph.decks:original,
  inputs:previous?.inputs??original.slice(0,2),mixer:previous?.mixer??'mixer'}
}

export function activate(sdk){
 if(sdk.state.graph.channels)return sdk.workspace()

 const {matrix,place}=sdk.session
 const root=present(sdk,sdk.session,false)
 sdk.layout(matrixLayout(root,fixedLayout(sdk,root,matrix),place,matrix,sdk.layoutCSS))
}

export {matrixTemplates as templates} from './templates.mjs'
export const sessionPresenter=(sdk,session)=>present(sdk,session,true)
