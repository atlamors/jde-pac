// Explicit source property allowlists. No source page bodies are read.
export const SOURCE_FIELDS = Object.freeze({
  events: ['Public title','Public introduction','Event date','Time zone','Date confirmed','Location','Entry','Street address','Directions link','Arrival','Accessibility','Parking','Payments','Family guidance','Volunteer instructions','Sample','Status'],
  activities: ['Event','Sample','Show publicly','Status','Public title','Public description','Schedule','Location','Price','Visitor notes','Display order'],
  vendors: ['Event','Market activity','Sample','Show publicly','Status','Public name','Vendor website'],
  shifts: ['Event','Sample','Show publicly','Status','Role','Public description','Shift'],
  meetings: ['Sample','Website preview','Public title','Public summary','Public agenda','Date','Location'],
  notices: ['Sample','Website preview','Name','Type','Date','Summary','Details','Action label','Link','Event'],
});

export function propertyQuery(fields) {
  return new URLSearchParams(fields.map(name => ['filter_properties',name])).toString();
}
