import {overview} from './templates.mjs'

// Both desks are compositions of the same registered widgets. No captured DOM.
export function activate(sdk){
 const spec=sdk.catalog.find(m=>m.kind==='ui'&&m.id===sdk.state.graph.ui)
 const templates=spec?.templates
 const build=templates?()=>templates.defaults(sdk):overview
 sdk.root.classList.add('workspace-stage')
 sdk.layout({host:sdk.root,titles:{},name:templates?.page?.title??spec?.title??'演奏',
  initial:build,defaults:build,capture(){return {nodes:{},release(){}}}})
}
