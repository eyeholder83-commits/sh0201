'use strict';
const CLOUD_ROOM='quizRooms/class21';
const plain=v=>JSON.parse(JSON.stringify(v));
function cloudInit(role) {
  if(!window.firebase || !window.QUIZ_FIREBASE_CONFIG || /REPLACE/.test(window.QUIZ_FIREBASE_CONFIG.projectId||'REPLACE'))throw Error('firebase-config.js에 Firebase 웹 앱 설정을 입력하세요.');
  const app=firebase.apps.find(x=>x.name==='quiz-'+role)||firebase.initializeApp(window.QUIZ_FIREBASE_CONFIG,'quiz-'+role);
  return {auth:app.auth(),db:app.firestore()};
}
function code4(used=new Set()){if(used.size>=10000)throw Error('입장 코드를 모두 사용했습니다.');const a=new Uint16Array(1);let code;do{do{crypto.getRandomValues(a)}while(a[0]>=60000);code=String(a[0]%10000).padStart(4,'0')}while(used.has(code));used.add(code);return code}
function roundId(){const bytes=new Uint8Array(16);crypto.getRandomValues(bytes);return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')}
function playerQuestion(q) {if(!q)return null;const d=q.data||{},out={};for(const k of ['options','items','leftItems','rightItems','cards'])if(Array.isArray(d[k]))out[k]=Array(d[k].length).fill('');if(q.type==='fill')out.answers=Array((d.answers||[]).length).fill('');if(q.type==='drag_drop')out.answerSlots=Array((d.answerSlots||[]).length).fill(null);return {id:q.id,type:q.type,timeLimit:q.timeLimit,points:q.points,data:out}}
function liveLeft(g){if(g.phase!=='question')return Math.max(0,g.remaining||0);if(!g.timeLimit)return 0;if(g.paused)return Math.max(0,g.remaining||0);return Math.max(0,Math.ceil(((g.deadline?.toMillis?.()??g.deadlineMs??0)-Date.now())/1000))}
