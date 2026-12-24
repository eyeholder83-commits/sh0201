'use strict';
// The live test is teacher-only and runs ONLY with the two explicitly fictitious test students.
async function runSecurityCheck(){
  const box=document.getElementById('security-output');box.classList.remove('hidden');box.textContent='';
  const log=t=>{box.textContent+=t+'\n'};
  if(!cloudReady||simMode||networkBusy){log('교사 로그인 후 다른 요청이 끝나면 실행하세요.');return}
  const s=cloudState;
  if(s.phase!=='start'||s.students.length!==2||!s.students.some(x=>x.id==='sSecurityA'&&x.number===1)||!s.students.some(x=>x.id==='sSecurityB'&&x.number===2)||s.questions.length!==1||s.questions[0].id!=='qSecurityTest'||s.questions[0].data.answer!==0){log('안전을 위해 먼저 교사용 비공개 ZIP의 보안점검_가상학생2명.json을 가져오세요. 실제 학급에서 실행하지 않습니다.');return}
  if(!confirm('실제 학생이 없는 가상 학급에서 Firebase 보안 점검을 실행할까요? 테스트 계정 3개를 임시로 만들고 종료 후 삭제합니다.'))return;
  networkBusy++;const apps=[];let success=0,failed=0,cleanupFailed=false;
  async function expect(label,fn,allow){try{await fn();if(!allow)throw Object.assign(Error('허용되지 않아야 할 요청이 승인됨'),{unexpected:true});log('통과 · '+label);success++}catch(e){if(!allow&&!e.unexpected&&String(e.code||'').includes('permission-denied')){log('통과 · '+label+' 차단');success++}else{log('실패 · '+label+' ('+(e.code||e.message)+')');failed++}}}
  async function makeClient(tag){const app=firebase.initializeApp(window.QUIZ_FIREBASE_CONFIG,'security-'+tag+'-'+roundId());apps.push(app);const auth=app.auth();await auth.setPersistence(firebase.auth.Auth.Persistence.NONE);const u=(await auth.signInAnonymously()).user;return {auth,db:app.firestore(),uid:u.uid,ref:p=>app.firestore().doc(CLOUD_ROOM+'/'+p)}}
  function attempt(c,n,code){return c.ref('attempts/'+c.uid).set({seat:String(n),code,at:stamp()})}
  function claim(c,n,code){const b=c.db.batch();b.set(c.ref('locks/'+n),{uid:c.uid,code});b.set(c.ref('bindings/'+c.uid),{seat:String(n)});return b.commit()}
  async function join(c,n,code){await attempt(c,n,code);return claim(c,n,code)}
  try{
    await commandCloud({action:'kick',id:'sSecurityA'});await commandCloud({action:'kick',id:'sSecurityB'});const codes=await cloudApi('codes');const p1=codes.find(x=>x.number===1).pin,p2=codes.find(x=>x.number===2).pin;
    if(!/^[0-9]{4}$/.test(p1)||!/^[0-9]{4}$/.test(p2)||p1===p2)throw Error('4자리 개인코드가 정상 생성되지 않았습니다.');success++;log('통과 · 서로 다른 4자리 숫자 코드');
    const [a,b,c]=await Promise.all([makeClient('A'),makeClient('B'),makeClient('C')]);
    await expect('시도 기록 없이 입장',()=>claim(c,2,p2),false);
    const wrong=String((Number(p2)+1)%10000).padStart(4,'0');
    await expect('잘못된 코드 시도 기록',()=>attempt(c,2,wrong),true);
    await expect('잘못된 코드 입장',()=>claim(c,2,wrong),false);
    await expect('기록과 다른 코드로 우회 입장',()=>claim(c,2,p2),false);
    await expect('10초 이내 재시도',()=>attempt(c,1,p1),false);
    await expect('학생 A 본인 번호 입장',()=>join(a,1,p1),true);
    await expect('학생 B 본인 번호 입장',()=>join(b,2,p2),true);
    log('다른 학생의 접속과 무관하게 재시도 제한 해제 대기 중…');
    await new Promise(r=>setTimeout(r,10500));
    await expect('재시도 대기 후 요청',()=>attempt(c,1,p1),true);
    await expect('다른 기기에서 동일 번호 중복 입장',()=>claim(c,1,p1),false);
    await expect('등록 UID의 다른 번호 전환',()=>join(a,2,p2),false);
    await expect('학생 A 본인 프로필 읽기',()=>a.ref('profiles/1').get({source:'server'}),true);
    await expect('학생 A가 B 프로필 읽기',()=>a.ref('profiles/2').get({source:'server'}),false);
    await expect('학생 전체 프로필 목록 읽기',()=>a.db.collection(CLOUD_ROOM+'/profiles').get({source:'server'}),false);
    await expect('교사 정답/관리 문서 읽기',()=>a.ref('admin/state').get({source:'server'}),false);
    await expect('다른 학생 입장 코드 읽기',()=>a.ref('codes/2').get({source:'server'}),false);
    await expect('학생이 자기 점수 수정',()=>a.ref('profiles/1').update({score:999}),false);
    await expect('학생이 게임 단계 변경',()=>a.ref('public/game').update({phase:'finish'}),false);
    await commandCloud({action:'start'});const game=(await a.ref('public/game').get({source:'server'})).data();const rr=game.round;
    if(!game.question||'answer'in game.question.data)throw Error('학생용 문항 정보에 정답이 노출되어 있습니다.');
    function submit(client,n,v){return client.ref('rounds/'+rr+'/answers/'+n).set({uid:client.uid,value:v,submittedAt:stamp()})}
    await expect('다른 학생 번호로 답안 제출',()=>submit(a,2,0),false);
    await expect('A 본인 답안 제출',()=>submit(a,1,0),true);
    await expect('B 본인 답안 제출',()=>submit(b,2,1),true);
    await expect('다른 학생 제출 답안 열람',()=>a.ref('rounds/'+rr+'/answers/2').get({source:'server'}),false);
    await expect('다른 학생 제출 답안 취소',()=>a.ref('rounds/'+rr+'/answers/2').delete(),false);
    await expect('이미 제출한 답안을 임의 덮어쓰기',()=>submit(a,1,1),false);
    await commandCloud({action:'reveal'});
    await expect('정답 확인 후 답안 삭제',()=>a.ref('rounds/'+rr+'/answers/1').delete(),false);
    await expect('정답 확인 후 다른 학생 답안 수정',()=>submit(b,2,0),false);
    const aa=(await a.ref('profiles/1').get({source:'server'})).data(),bb=(await b.ref('profiles/2').get({source:'server'})).data();
    if(aa.score!==10||bb.score!==0)throw Error('실제 채점 결과가 예상과 다릅니다.');success++;log('통과 · 정오답별 실제 Firebase 점수 분리');
    await commandCloud({action:'kick',id:'sSecurityA'});
    await expect('교사가 접속 해제한 학생의 데이터 접근',()=>a.ref('profiles/1').get({source:'server'}),false);
  }catch(e){failed++;log('점검 중 오류 · '+(e.code||e.message))}
  finally{
    try{await commandCloud({action:'reset'});await commandCloud({action:'kick',id:'sSecurityA'});await commandCloud({action:'kick',id:'sSecurityB'});}catch(e){cleanupFailed=true;log('정리 오류: 교사 콘솔에서 초기화 및 가상 학생 접속 해제를 하세요.')}
    for(const app of apps){try{const u=app.auth().currentUser;if(u){await teacherRef('attempts/'+u.uid).delete();await u.delete()}}catch(e){cleanupFailed=true;log('임시 인증 계정 자동 삭제 실패: Firebase Authentication 사용자 목록을 확인하세요.')}try{await app.delete()}catch{}}
    networkBusy--;try{applyLive(await currentSnapshot(),true)}catch{}log('결과: 통과 '+success+'건, 실패 '+failed+'건'+(cleanupFailed?' · 정리 확인 필요':''));if(!failed&&!cleanupFailed)log('실제 학급 자료를 가져와 수업을 준비할 수 있습니다.');else log('실제 학급 자료를 가져오기 전에 오류를 해결해 주세요.');
  }
}
