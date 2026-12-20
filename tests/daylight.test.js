import {test} from 'node:test'
import assert from 'node:assert/strict'
import {lightPeriod} from '../src/lib/daylight.js'

test('按本地时间在 06:00、17:00、19:00 切换，含整点前一秒',()=>{
  for(const [hour,minute,second,mode] of [
    [5,59,59,'night'],[6,0,0,'day'],[16,59,59,'day'],
    [17,0,0,'dusk'],[18,59,59,'dusk'],[19,0,0,'night']
  ]){
    const now=new Date(2026,11,20,hour,minute,second)
    assert.equal(lightPeriod(now).mode,mode,now.toString())
  }
})

test('同一夜晚的时段标记跨年不变，次日的相同时段标记不同',()=>{
  const first=new Date(2026,11,31,19)
  const expected={mode:'night',since:first.getTime()}
  assert.deepEqual(lightPeriod(first),expected)
  assert.deepEqual(lightPeriod(new Date(2027,0,1,0)),expected)
  assert.deepEqual(lightPeriod(new Date(2027,0,1,5,59)),expected)
  assert.notEqual(lightPeriod(new Date(2027,0,1,19)).since,expected.since)
})
