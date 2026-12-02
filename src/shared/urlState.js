// Explorer state <-> URL hash. Pure: no three, no DOM.

/** Layer modes as [hash key, label]; the index is the shader's uMode. */
export const MODES = [['sat', 'Satellite'], ['bare', 'Bare earth'], ['elev', 'Elevation'], ['slope', 'Slope'], ['rough', 'Roughness'],
  ['ndvi', 'Vegetation · NDVI'], ['ndwi', 'Water · NDWI'], ['facc', 'Flow accumulation'], ['fdir', 'Flow direction']];

const DEFAULT_AOI = 'AOI_0008';

/** Hash (with or without '#') -> { aoi, mode, heat, towers, grid, patch }. patch is not validated here. */
export function parseHash(hash, aoiIds, modes = MODES) {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  const layer = q.get('layer');
  return {
    aoi: aoiIds.includes(q.get('aoi')) ? q.get('aoi') : DEFAULT_AOI,
    mode: layer === null ? 1 : Math.max(0, modes.findIndex(m => m[0] === layer)),
    heat: q.get('heat') !== '0', towers: q.get('towers') === '1', grid: q.get('grid') === '1',
    patch: q.get('patch'),
  };
}

/** State -> '#aoi=..&layer=..' plus only the non-default flags and the patch. */
export function formatHash(state, modes = MODES) {
  const q = new URLSearchParams({ aoi: state.aoi, layer: modes[state.mode][0] });
  if (!state.heat) q.set('heat', '0');
  if (state.towers) q.set('towers', '1');
  if (state.grid) q.set('grid', '1');
  if (state.patch) q.set('patch', state.patch);
  return '#' + q.toString();
}
