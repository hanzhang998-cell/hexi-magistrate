'use strict';
require('../public/county/build.js');
require('../public/county/frontier-map.js');
require('../public/county/county-map.js');
for(const id of ['water','economy','career','affairs','city','city-plan','urban-growth','frontier','households','private-works',
  'borough','tenure','employment','education','civic','villages','watershed','industry','justice','regions','border',
  'society-kin','society-trade','society-court','town-kin','town-choices','town-family','society',
  'domains','reign','history'])require('../public/reign/'+id+'.js');
const terrain=require('./city-terrain.cjs')();
const start=(scenario='town',origin='scholar',site=null,mode='normal')=>Reign.campaign(scenario,origin,terrain.kind,site,mode);
const load=file=>Reign.load(file,terrain.kind);
module.exports={terrain,start,load};
