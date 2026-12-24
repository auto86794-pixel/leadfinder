import test from "node:test";
import assert from "node:assert/strict";
import {cleanLead,parseChanges} from "../app/lib/lead-schema.js";
test("sanitize lead and validate changes",()=>{const r=cleanLead({id:"manual-1",name:" Próba ",website:"javascript:alert(1)",status:"invalid"});assert.equal(r.name,"Próba");assert.equal(r.website,"");assert.equal(r.status,"Új lead");assert.equal(parseChanges({upserts:[{id:"a",name:"Teszt"}],deletes:["a"]}),null);assert.equal(parseChanges({upserts:[{id:"a",name:"Teszt"}],deletes:["b"]}).upserts.length,1)});
