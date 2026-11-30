import assert from 'node:assert/strict';
import { sample } from './sample.mjs';
import * as S from '../lib/stats.js';
const now = new Date(2026, 10, 30, 12);
const mk = (daysAgo, answers, outcome) => ({ id: Math.random()+'', createdAt: new Date(2026, 10, 30 - daysAgo, 10).toISOString(), answers, readable: {}, outcome });
const rs = [
  mk(0, { q1: 'student', q2: 'o2', q3: ['o1','o3'], q4: 5, q5: '밀밀' }, 'a'),
  mk(0, { q1: 'worker', q4: 2, q5: '=SUM(A1)' }, 'b'),
  mk(3, { q1: 'job', q4: 3 }, 'c'),
  mk(40, { q1: 'job', q4: 1 }, null),
];
const k = S.kpis(rs, now); assert.deepEqual([k.total,k.today,k.week], [4,2,3]);
assert.equal(S.filterByDays(rs, 30, now).length, 3);
const ds = S.dailySeries(rs, 7, now); assert.equal(ds.length, 7); assert.equal(ds[6].n, 2); assert.equal(ds[3].n, 1);
const os = S.outcomeStats(sample, rs); assert.deepEqual(os.map(o=>o.n), [1,1,1,1]); assert.equal(os[3].name, '결과 없음');
const qs = S.questionStats(sample, rs);
assert.deepEqual(qs[0].bars.map(b=>b.n), [1,1,2]);
assert.deepEqual(qs[2].bars.map(b=>b.n), [1,0,1]);
assert.equal(qs[3].avg, (5+2+3+1)/4);
assert.equal(qs[4].list.length, 2);
const csv = S.toCsv(sample, rs);
assert.ok(csv.startsWith('﻿응답 일시,결과,1. 지금 하고 있는 일은?'));
assert.match(csv, /'=SUM\(A1\)/);
console.log(csv.split('\r\n').slice(0,3).join('\n'));
console.log('STATS OK');
