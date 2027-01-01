// Callers choose which fields may be searched and normalize them once.
// Keep the full query for exact-match ranking, including internal spaces.
export const normalizeSearch=value=>value.normalize('NFKC').trim().toLowerCase()
export function searchQuery(value){
 const text=normalizeSearch(value),terms=text?text.split(/\s+/):[]
 return {text,terms,matches:fields=>terms.every(term=>fields.some(field=>field.includes(term)))}
}
