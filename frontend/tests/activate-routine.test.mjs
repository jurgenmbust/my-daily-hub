import test from "node:test";
import assert from "node:assert/strict";
import { fullRoutineDocument } from "../src/activate-routine.mjs";
test("activation changes only version/mode/pending flag, preserving the source and existing version", () => {
  const original={schema_version:2,import_mode:"create",plan:{external_id:"fixture",version:"1",strength_clearance_pending:true,days:[{weekday:1,exercises:[{id:"strength"}]}],temporary_days:[{weekday:1,exercises:[{id:"walk"}]}],nutrition:{calories:{min:1500,max:1700}},source_document:{medical:{pending:true}}}};
  const snapshot=structuredClone(original), next=fullRoutineDocument(original,"full-unique");
  assert.deepEqual(original,snapshot);assert.equal(next.import_mode,"update");assert.equal(next.plan.strength_clearance_pending,false);assert.equal(next.plan.version,"full-unique");
  const expected=structuredClone(original);expected.import_mode="update";expected.plan.strength_clearance_pending=false;expected.plan.version="full-unique";assert.deepEqual(next,expected);
  next.plan.days[0].exercises[0].id="changed";assert.equal(original.plan.days[0].exercises[0].id,"strength");
  assert.throws(()=>fullRoutineDocument({plan:{strength_clearance_pending:false}},"2"));
});
