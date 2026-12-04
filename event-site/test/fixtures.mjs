// Generated test records only; no workspace identifiers or copied PAC content.
export const id=n=>n.toString(16).padStart(32,'0');
const rt=value=>[{type:'text',text:{content:value}}];
const text=value=>({type:'rich_text',rich_text:rt(value)});
const flag=value=>({type:'checkbox',checkbox:value});
const option=value=>({type:'select',select:{name:value}});
const relation=(...values)=>({type:'relation',relation:values.map(id=>({id})),has_more:false});
const when=(end=true)=>({type:'date',date:{start:'2030-01-04T16:00:00+00:00',end:end?'2030-01-04T17:00:00+00:00':null,time_zone:null}});
const url=value=>({type:'url',url:value});
export function fixture(){
  const config={eventId:id(1),slug:'sample-fair',snapshotSource:id(20),indexId:id(21),pages:{homepage:id(22),visitor:id(23),volunteers:id(24)},sources:{events:id(30),activities:id(31),vendors:id(32),shifts:id(33),meetings:id(34),notices:id(35)}};
  const row=(n,source,properties)=>({object:'page',id:id(n),parent:{data_source_id:config.sources[source]},last_edited_time:'2030-01-01T00:00:00.000Z',properties});
  const event=row(1,'events',{'Public title':text('Sample fair'),'Public introduction':text('A generated public introduction.'),'Event date':when(),'Time zone':text('UTC'),'Date confirmed':flag(true),Location:text('Sample hall'),Entry:text('Free'),Sample:flag(true),Status:option('Planning'),'Street address':text(''),'Directions link':url(null),Arrival:text('Use the main door.'),Accessibility:text('Step-free entry.'),Parking:text('Follow the signs.'),Payments:text('Check with each stall.'),'Family guidance':text('Stay with your adult.'),'Volunteer instructions':text('Choose a suitable role.'),Private:text('PRIVATE-CANARY-DO-NOT-PUBLISH')});
  const common={Event:relation(id(1)),Sample:flag(true),'Show publicly':flag(true),Status:option('Confirmed')};
  const activities=[row(2,'activities',{...common,'Public title':text('Make a card'),'Public description':text('Supplies provided.'),Schedule:when(),Location:text('Craft corner'),Price:text('Free'),'Visitor notes':text(''),'Display order':{type:'number',number:1}})];
  const vendors=[row(3,'vendors',{...common,'Market activity':relation(id(2)),'Public name':text('Example maker'),'Vendor website':url('https://example.org')})];
  const shifts=[row(4,'shifts',{...common,Status:option('Open'),Role:text('Welcome helper'),'Public description':text('Show visitors around.'),Shift:when(),Contact:text('PRIVATE-CONTACT-CANARY')})];
  const meetings=[row(5,'meetings',{Sample:flag(true),'Website preview':flag(true),'Public title':text('Community meeting'),'Public summary':text('All welcome.'),'Public agenda':text('Introductions\nUpcoming activities'),Date:when(),Location:text('Meeting room')})];
  const notices=[row(6,'notices',{Sample:flag(true),'Website preview':flag(true),Name:{type:'title',title:rt('Lunch deadline')},Type:option('Deadline'),Date:when(false),Summary:text('Place your order.'),Details:text(''),Link:url('https://example.org/order'),'Action label':text('Order lunch'),Event:relation()})];
  return {config,source:{event,activities,vendors,shifts,meetings,notices}};
}
export const setText=(row,name,value)=>{row.properties[name]=text(value);};
export const setChoice=(row,name,value)=>{row.properties[name]=option(value);};
export const setFlag=(row,name,value)=>{row.properties[name]=flag(value);};
export const hydrate=block=>({...block,children:(block[block.type].children??[]).map(hydrate)});
export function pageMetadata(audience,revision,slug='sample-fair'){
 return {properties:{Sample:flag(true),Publication:option('Preview'),Audience:option(audience),Schema:{number:1},Revision:text(revision),Slug:text(slug)}};
}
