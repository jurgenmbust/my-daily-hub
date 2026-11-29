import test from "node:test";
import assert from "node:assert/strict";
import { formatDuration, formatDurationRange, durationParts, changeDurationPart } from "../src/duration.mjs";
test("durations show minutes, hours and mixed ranges without changing stored seconds", () => {
  assert.equal(formatDurationRange({min:900,max:1800}), "15–30 min");
  assert.equal(formatDuration(5400), "1 h 30 min");
  assert.equal(formatDurationRange({min:3600,max:7200}), "1–2 h");
  assert.equal(formatDurationRange({min:2700,max:5400}), "45 min–1 h 30 min");
  assert.equal(formatDuration(30,"es"), "0,5 min");
  assert.equal(formatDuration(30,"en"), "0.5 min");
  assert.equal(formatDuration(null), "—");assert.equal(formatDuration(0), "0 min");
  assert.equal(formatDurationRange({min:null,max:900}), "—–15 min");
});
test("hours and minutes input preserves nulls and converts back to integer seconds", () => {
  assert.deepEqual(durationParts(null),{hours:"",minutes:""});
  assert.deepEqual(durationParts(5400),{hours:1,minutes:30});
  assert.equal(changeDurationPart(null,"minutes","15"),900);
  assert.equal(changeDurationPart(900,"hours","1"),4500);
  assert.equal(changeDurationPart(4500,"minutes","30"),5400);
  assert.equal(changeDurationPart(null,"minutes","0.5"),30);
  assert.equal(changeDurationPart(900,"minutes",""),null);
  assert.equal(changeDurationPart(null,"minutes","0"),0);
  assert.equal(changeDurationPart(1,"hours","0"),1);
});
