export const parent = { origin: 'https://www.snfwoundcare.com', path: '/webscraper' };
export const powr = { origin: 'https://www.powr.io', path: '/plugins/form-builder/wix_cached_view' };
export const intended = { pageId: 'l1unl', compId: 'comp-jzmmvfvq' };
export const master = { pageId: 'masterPage', compId: 'comp-kjs4l6v7' };

// These selectors and native control types were verified against the intended POWR document.
export const fields = [
  ['facility', 'Facility name', '40bade34_1566475208407', 'input', ['text']],
  ['company', 'Company type (SNF Facility)', '6036c494_1566477354711', 'input', ['radio', 'checkbox'], 'SNF Facility'],
  ['beds', 'Number of beds', '0fdc12ef_1566475555066', 'input', ['text', 'number']],
  ['count', 'Number of facilities', '9337f9bb_1566475588935', 'input', ['text', 'number']],
  ['phone', 'Phone', '1d375c92_1566475636535', 'input', ['text', 'tel']],
  ['address', 'Mailing address and ZIP', 'af6e3d3a_1566475679218', 'input', ['text']],
  ['corporate', 'Corporate', '6618eaac_1566475714942', 'textarea', ['textarea']],
  ['role', 'Contact role', 'fe097e81_1566475799670', 'select', ['select-one']],
  ['name', 'Contact name', 'f64438a1_1566475929713', 'input', ['text']],
  ['email', 'Contact email', 'f9ab0944_1566475945461', 'input', ['text', 'email']],
];
