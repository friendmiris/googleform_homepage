import { normalizeForm } from '../lib/schema.js';
// 이름(label)로 값을 적은 입력도 normalize 가 id 로 바꿔주는지 같이 확인
export const sample = normalizeForm({
  title: '청년 프로그램 신청',
  description: '간단한 질문으로 맞는 프로그램을 안내해요.',
  questions: [
    { id: 'q1', type: 'single', label: '지금 하고 있는 일은?', required: true, options: [{id:'student',label:'학생'},{id:'worker',label:'직장인'},{id:'job',label:'취업 준비'}] },
    { id: 'q2', type: 'single', label: '어느 학년인가요?', required: true, options: ['1~2학년','3~4학년'], showIf: { match:'all', rules:[{q:'q1',is:'eq',v:'student'}] } },
    { id: 'q3', type: 'multi', label: '관심 분야 (복수)', options: ['독서','봉사','운동'] },
    { id: 'q4', type: 'scale', label: '참여 의지는?', min:1, max:5, minLabel:'낮음', maxLabel:'높음', required:true },
    { id: 'q5', type: 'text', label: '이름을 알려주세요', required:true, showIf:{match:'any',rules:[{q:'q4',is:'gte',v:4},{q:'q1',is:'eq',v:'직장인'}]} },
  ],
  outcomes: [
    { id:'a', emoji:'🎓', title:'캠퍼스 반', body:'{{q5}}님, {{q2}} 학생에게 추천해요', when:{match:'all',rules:[{q:'q1',is:'eq',v:'student'},{q:'q4',is:'gte',v:4}]} },
    { id:'b', emoji:'💼', title:'퇴근 후 반', body:'직장인 모임', when:{match:'all',rules:[{q:'q1',is:'eq',v:'worker'}]} },
    { id:'c', title:'일반 안내', body:'기본 결과' },
  ],
});
