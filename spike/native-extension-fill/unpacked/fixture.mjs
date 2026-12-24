export const parentOrigin = 'http://127.0.0.1:3750';
export const frameOrigin = 'http://localhost:3751';
export const frameUrl = frameOrigin + '/mock-form';
export const parentPages = new Map([
  [parentOrigin + '/', 1],
  [parentOrigin + '/zero', 0],
  [parentOrigin + '/multiple', 2],
]);

// POWR field names from server.js. Notes have no mapped production control.
export const fields = [
  ['Facility', 'input', '40bade34_1566475208407', 'facility'],
  ['Company type', 'input', '6036c494_1566477354711', 'company'],
  ['Beds', 'input', '0fdc12ef_1566475555066', 'beds'],
  ['Number of facilities', 'input', '9337f9bb_1566475588935', 'count'],
  ['Phone', 'input', '1d375c92_1566475636535', 'phone'],
  ['Address', 'input', 'af6e3d3a_1566475679218', 'address'],
  ['Corporate', 'textarea', '6618eaac_1566475714942', 'corporate'],
  ['Contact role', 'select', 'fe097e81_1566475799670', 'role'],
  ['Contact name', 'input', 'f64438a1_1566475929713', 'name'],
  ['Contact email', 'input', 'f9ab0944_1566475945461', 'email'],
];
