    const QUESTION_TYPES = {
      short: '단답형',
      mcq: '객관식',
      multi: '복수선택형',
      combo_mcq: '조합형 객관식',
      combo_multi: '조합형 복수선택형',
      reference: '자료제시형',
      ox: 'OX형',
      fill: '빈칸채우기형',
      order: '순서배열형',
      match: '짝맞추기형',
      classify: '분류형',
      essay: '서술형',
      img_select: '이미지선택형',
      img_touch: '이미지터치형',
      drag_drop: '드래그앤드롭형',
      draw: '그리기형'
    };


    function ensureStudentResponseObj(studentId) {
      if (!state.responses[studentId]) {
        state.responses[studentId] = {
          submitted: false,
          draft: null,
          value: null,
          isCorrect: false,
          earned: 0
        };
      }
      return state.responses[studentId];
    }

    // 입력된 초안(draft)이 유효한지 검사
    function hasValidDraft(q, draft) {
      if (!q || draft === null || draft === undefined) return false;
      switch (q.type) {
        case 'short':
        case 'reference':
        case 'essay':
          return String(draft).trim().length > 0;
        case 'mcq':
        case 'combo_mcq':
        case 'img_select':
          return typeof draft === 'number';
        case 'multi':
        case 'combo_multi':
          return Array.isArray(draft) && draft.length > 0;
        case 'ox':
          return draft === 'O' || draft === 'X';
        case 'fill':
          return Array.isArray(draft) && draft.length === (q.data.answers || []).length && draft.every(v => String(v || '').trim().length > 0);
        case 'order':
          return Array.isArray(draft) && draft.length === (q.data.items || []).length;
        case 'match':
          return Array.isArray(draft) && draft.length === (q.data.leftItems || []).length && draft.every(v => typeof v === 'number');
        case 'classify':
          return Array.isArray(draft) && draft.length === (q.data.items || []).length && draft.every(v => v === 'A' || v === 'B');
        case 'img_touch':
          return typeof draft === 'object' && typeof draft.x === 'number';
        case 'drag_drop':
          return Array.isArray(draft) && draft.length === (q.data.answerSlots || []).length && draft.every(v => typeof v === 'number');
        case 'draw':
          return typeof draft === 'object' && draft.strokeCount > 0;
        default:
          return false;
      }
    }


    function renderTabletStatusPill() {
      const pill = document.getElementById('tablet-status-pill');
      if (!pill) return;
      const resp = state.responses[state.activeTabletStudentId];

      if (state.gamePhase === 'revealed') {
        pill.textContent = '채점 완료';
        pill.className = 'text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800';
      } else if (state.timeExpired) {
        pill.textContent = '시간 종료 (입력 마감)';
        pill.className = 'text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800';
      } else if (resp?.submitted) {
        pill.textContent = '제출 완료';
        pill.className = 'text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800';
      } else {
        pill.textContent = '답안 작성 중';
        pill.className = 'text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800';
      }
    }

    function renderTabletAnswerStage(student) {
      const q = getCurrentQuestion();
      if (!q) return;
      const resp = ensureStudentResponseObj(student.id);

      document.getElementById('tablet-q-header').innerHTML =
        `<i class="fa-solid fa-pen-to-square text-emerald-600 mr-1"></i>Q${state.currentQIdx + 1} [${QUESTION_TYPES[q.type]}] 답안 패드 (문제는 칠판 확인)`;

      renderTabletStatusPill();

      // 자동 채점 결과 배너 (교사가 칠판에서 '정답확인'을 눌렀을 때 표시)
      const banner = document.getElementById('tablet-grade-banner');
      if (state.gamePhase === 'revealed') {
        banner.classList.remove('hidden');
        if (!resp.submitted) {
          banner.className = 'rounded-xl p-3.5 font-extrabold text-sm flex items-center justify-between bg-slate-200 text-slate-700';
          banner.innerHTML = `<span><i class="fa-solid fa-circle-minus mr-1.5"></i>답안 미제출 (오답 처리)</span><span>+0점</span>`;
        } else if (resp.isCorrect) {
          banner.className = 'rounded-xl p-3.5 font-extrabold text-sm flex items-center justify-between bg-emerald-100 text-emerald-900 border border-emerald-300';
          banner.innerHTML = `<span><i class="fa-solid fa-circle-check text-emerald-600 mr-1.5"></i>정답입니다! 축하합니다!</span><span>+${resp.earned}점</span>`;
        } else {
          banner.className = 'rounded-xl p-3.5 font-extrabold text-sm flex items-center justify-between bg-rose-100 text-rose-900 border border-rose-300';
          banner.innerHTML = `<span><i class="fa-solid fa-circle-xmark text-rose-600 mr-1.5"></i>아쉽지만 오답입니다.</span><span>+0점</span>`;
        }
      } else {
        banner.classList.add('hidden');
      }

      renderTabletInputPad(q, resp);
    }

    // 태블릿 16종 유형별 전용 답안 입력 패드 (문제 지문/선지 내용 없이 번호·기호·입력창만 제공!)
    function renderTabletInputPad(q, resp) {
      const pad = document.getElementById('tablet-input-pad');
      const locked = resp.submitted || state.timeExpired || state.gamePhase === 'revealed';
      const disAttr = locked ? 'disabled' : '';
      const d = q.data;

      if (q.type === 'short' || q.type === 'reference') {
        const val = resp.draft ?? '';
        pad.innerHTML = `
          <div class="space-y-2">
            <label class="text-xs font-bold text-slate-500">칠판의 문제를 읽고 정답 단어를 입력하세요</label>
            <input type="text" ${disAttr} value="${escapeHtml(val)}"
              oninput="updateDraftText(this.value)"
              onkeydown="if(event.key==='Enter') submitTabletAnswer()"
              class="w-full px-4 py-3.5 rounded-xl border-2 border-slate-300 focus:border-emerald-500 focus:outline-none text-base font-extrabold disabled:bg-slate-100"
              placeholder="정답을 입력하세요" />
          </div>`;
      } else if (q.type === 'mcq' || q.type === 'combo_mcq') {
        const count = (d.options || []).length || 4;
        pad.innerHTML = `
          <p class="text-xs font-bold text-slate-500 mb-2.5">칠판의 보기를 읽고 정답 번호 하나를 고르세요</p>
          <div class="grid grid-cols-2 gap-3">
            ${Array.from({ length: count }, (_, idx) => {
              const active = resp.draft === idx;
              return `
                <button ${disAttr} onclick="selectSingleOption(${idx})"
                  class="py-5 rounded-2xl border-2 font-display text-2xl transition ${
                    active
                      ? 'bg-emerald-600 border-emerald-600 text-white shadow-md scale-[1.01]'
                      : 'bg-white border-slate-300 text-slate-700 hover:border-emerald-400'
                  } disabled:opacity-60">
                  ${idx + 1}번
                </button>`;
            }).join('')}
          </div>`;
      } else if (q.type === 'multi' || q.type === 'combo_multi') {
        const count = (d.options || []).length || 4;
        const arr = Array.isArray(resp.draft) ? resp.draft : [];
        pad.innerHTML = `
          <p class="text-xs font-bold text-slate-500 mb-2.5">해당하는 정답 번호를 모두 고르세요 (복수 선택)</p>
          <div class="grid grid-cols-2 gap-3">
            ${Array.from({ length: count }, (_, idx) => {
              const active = arr.includes(idx);
              return `
                <button ${disAttr} onclick="toggleMultiOption(${idx})"
                  class="py-5 rounded-2xl border-2 font-display text-2xl transition ${
                    active
                      ? 'bg-indigo-600 border-indigo-600 text-white shadow-md'
                      : 'bg-white border-slate-300 text-slate-700 hover:border-indigo-400'
                  } disabled:opacity-60">
                  ${idx + 1}번 ${active ? '✓' : ''}
                </button>`;
            }).join('')}
          </div>`;
      } else if (q.type === 'ox') {
        pad.innerHTML = `
          <div class="grid grid-cols-2 gap-4 py-2">
            <button ${disAttr} onclick="selectOxOption('O')"
              class="py-8 rounded-3xl border-4 font-display text-6xl transition ${
                resp.draft === 'O'
                  ? 'bg-sky-500 border-sky-600 text-white shadow-lg scale-[1.02]'
                  : 'bg-sky-50 border-sky-200 text-sky-600 hover:bg-sky-100'
              } disabled:opacity-60">O</button>
            <button ${disAttr} onclick="selectOxOption('X')"
              class="py-8 rounded-3xl border-4 font-display text-6xl transition ${
                resp.draft === 'X'
                  ? 'bg-rose-500 border-rose-600 text-white shadow-lg scale-[1.02]'
                  : 'bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100'
              } disabled:opacity-60">X</button>
          </div>`;
      } else if (q.type === 'fill') {
        const count = (d.answers || []).length || 1;
        const rLabels = ['㉠', '㉡', '㉢', '㉣'];
        if (!Array.isArray(resp.draft) || resp.draft.length !== count) {
          resp.draft = Array(count).fill('');
        }
        pad.innerHTML = `
          <div class="space-y-2.5">
            <p class="text-xs font-bold text-slate-500">칠판의 빈칸 순서에 맞게 답을 채우세요</p>
            ${resp.draft.map((v, idx) => `
              <div class="flex items-center gap-2.5">
                <span class="px-3 py-2.5 rounded-xl bg-slate-800 text-white font-extrabold text-xs">빈칸 ${rLabels[idx] || (idx + 1)}</span>
                <input type="text" ${disAttr} value="${escapeHtml(v)}"
                  oninput="updateFillDraft(${idx}, this.value)"
                  class="flex-1 px-3.5 py-2.5 rounded-xl border-2 border-slate-300 focus:border-emerald-500 focus:outline-none text-sm font-bold disabled:bg-slate-100"
                  placeholder="${rLabels[idx] || (idx + 1)} 정답 입력" />
              </div>`).join('')}
          </div>`;
      } else if (q.type === 'order') {
        const labels = ['가', '나', '다', '라'];
        const count = (d.items || []).length || 4;
        const arr = Array.isArray(resp.draft) ? resp.draft : [];
        pad.innerHTML = `
          <div class="space-y-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-slate-500">올바른 순서대로 기호를 차례로 누르세요</span>
              <button ${disAttr} onclick="clearOrderDraft()" class="text-xs font-bold text-rose-600 hover:underline disabled:opacity-40">다시 배열</button>
            </div>
            <div class="p-3 rounded-xl bg-slate-100 border border-slate-200 min-h-[48px] flex items-center justify-center gap-2 font-extrabold text-base text-slate-800">
              ${arr.length ? arr.map(i => `<span class="px-3 py-1 rounded-lg bg-amber-400 text-slate-950">${labels[i]}</span>`).join('<i class="fa-solid fa-arrow-right text-slate-400 text-xs"></i>') : '<span class="text-xs text-slate-400">기호를 순서대로 터치하세요</span>'}
            </div>
            <div class="grid grid-cols-4 gap-2.5">
              ${Array.from({ length: count }, (_, idx) => {
                const used = arr.includes(idx);
                return `
                  <button ${disAttr || used ? 'disabled' : ''} onclick="pushOrderDraft(${idx})"
                    class="py-3.5 rounded-xl border-2 font-extrabold text-lg transition ${
                      used ? 'bg-slate-100 border-slate-200 text-slate-300' : 'bg-white border-slate-300 text-slate-800 hover:border-amber-400'
                    }">
                    ${labels[idx]}
                  </button>`;
              }).join('')}
            </div>
          </div>`;
      } else if (q.type === 'match') {
        const count = (d.leftItems || []).length || 3;
        const rLabels = ['㉠', '㉡', '㉢'];
        if (!Array.isArray(resp.draft) || resp.draft.length !== count) {
          resp.draft = Array(count).fill(null);
        }
        pad.innerHTML = `
          <div class="space-y-2.5">
            <p class="text-xs font-bold text-slate-500">칠판의 좌측 번호(1~${count})와 알맞은 우측 기호를 연결하세요</p>
            ${resp.draft.map((sel, lIdx) => `
              <div class="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
                <span class="px-3 py-1 rounded-lg bg-indigo-600 text-white font-extrabold text-xs">항목 ${lIdx + 1}</span>
                <i class="fa-solid fa-arrows-left-right text-slate-400 text-xs"></i>
                <div class="flex gap-1.5">
                  ${rLabels.map((rl, rIdx) => `
                    <button ${disAttr} onclick="selectMatchPair(${lIdx}, ${rIdx})"
                      class="px-3.5 py-1.5 rounded-lg border font-extrabold text-sm transition ${
                        sel === rIdx ? 'bg-amber-400 border-amber-500 text-slate-950' : 'bg-white border-slate-300 text-slate-600'
                      } disabled:opacity-60">${rl}</button>
                  `).join('')}
                </div>
              </div>`).join('')}
          </div>`;
      } else if (q.type === 'classify') {
        const count = (d.items || []).length || 4;
        if (!Array.isArray(resp.draft) || resp.draft.length !== count) {
          resp.draft = Array(count).fill(null);
        }
        pad.innerHTML = `
          <div class="space-y-2.5">
            <p class="text-xs font-bold text-slate-500">칠판의 각 항목을 그룹 [A] 또는 [B]로 분류하세요</p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              ${resp.draft.map((sel, idx) => `
                <div class="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
                  <span class="font-extrabold text-xs text-slate-700">항목 ${idx + 1}</span>
                  <div class="flex gap-1.5">
                    <button ${disAttr} onclick="selectClassifyItem(${idx}, 'A')"
                      class="px-3.5 py-1.5 rounded-lg border font-extrabold text-xs ${
                        sel === 'A' ? 'bg-sky-600 border-sky-600 text-white' : 'bg-white border-slate-300 text-slate-600'
                      } disabled:opacity-60">A</button>
                    <button ${disAttr} onclick="selectClassifyItem(${idx}, 'B')"
                      class="px-3.5 py-1.5 rounded-lg border font-extrabold text-xs ${
                        sel === 'B' ? 'bg-pink-600 border-pink-600 text-white' : 'bg-white border-slate-300 text-slate-600'
                      } disabled:opacity-60">B</button>
                  </div>
                </div>`).join('')}
            </div>
          </div>`;
      } else if (q.type === 'essay') {
        const val = resp.draft ?? '';
        pad.innerHTML = `
          <div class="space-y-2">
            <label class="text-xs font-bold text-slate-500">칠판의 발문을 읽고 서술형 답안을 작성하세요</label>
            <textarea rows="4" ${disAttr} oninput="updateDraftText(this.value)"
              class="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-300 focus:border-emerald-500 focus:outline-none text-sm font-semibold disabled:bg-slate-100"
              placeholder="핵심 내용을 포함하여 문장으로 서술하세요...">${escapeHtml(val)}</textarea>
          </div>`;
      } else if (q.type === 'img_select') {
        const cLabels = ['A', 'B', 'C', 'D'];
        pad.innerHTML = `
          <p class="text-xs font-bold text-slate-500 mb-2.5">칠판에 제시된 이미지 카드 중 정답 기호를 선택하세요</p>
          <div class="grid grid-cols-2 gap-3">
            ${cLabels.map((lb, idx) => `
              <button ${disAttr} onclick="selectSingleOption(${idx})"
                class="py-5 rounded-2xl border-2 font-display text-2xl transition ${
                  resp.draft === idx
                    ? 'bg-emerald-600 border-emerald-600 text-white shadow-md'
                    : 'bg-white border-slate-300 text-slate-700 hover:border-emerald-400'
                } disabled:opacity-60">카드 ${lb}</button>
            `).join('')}
          </div>`;
      } else if (q.type === 'img_touch') {
        // 태블릿에는 문제 그림을 숨기고 A~D / 1~4 동기화 좌표 터치패드만 제공!
        const pt = resp.draft;
        const pinSvg = pt
          ? `<circle cx="${(pt.x / 100) * 300}" cy="${(pt.y / 100) * 200}" r="12" fill="rgba(16,185,129,0.28)" stroke="#059669" stroke-width="2.5"/>
             <circle cx="${(pt.x / 100) * 300}" cy="${(pt.y / 100) * 200}" r="4.5" fill="#059669"/>`
          : '';
        pad.innerHTML = `
          <div class="space-y-2">
            <div class="flex items-center justify-between text-xs font-bold text-slate-500">
              <span>칠판 그림의 격자(A~D, 1~4)를 보고 정답 위치를 터치하세요</span>
              ${pt ? `<span class="text-emerald-700">선택 좌표 (${pt.x}%, ${pt.y}%)</span>` : ''}
            </div>
            <div id="tablet-touch-grid" onclick="${locked ? '' : 'onTabletTouchPadClick(event)'}"
              class="rounded-2xl border-2 ${locked ? 'border-slate-200 opacity-75' : 'border-emerald-400 cursor-crosshair'} bg-slate-900 overflow-hidden select-none">
              <svg viewBox="0 0 300 200" class="w-full h-auto block">
                <rect x="0" y="0" width="300" height="200" fill="#0f172a"/>
                <g stroke="rgba(148,163,184,0.35)" stroke-width="1" stroke-dasharray="4,4">
                  <line x1="75" y1="0" x2="75" y2="200"/><line x1="150" y1="0" x2="150" y2="200"/><line x1="225" y1="0" x2="225" y2="200"/>
                  <line x1="0" y1="50" x2="300" y2="50"/><line x1="0" y1="100" x2="300" y2="100"/><line x1="0" y1="150" x2="300" y2="150"/>
                </g>
                <g fill="#94a3b8" font-size="11" font-weight="bold">
                  <text x="33" y="15">A</text><text x="108" y="15">B</text><text x="183" y="15">C</text><text x="258" y="15">D</text>
                  <text x="6" y="30">1</text><text x="6" y="80">2</text><text x="6" y="130">3</text><text x="6" y="180">4</text>
                </g>
                ${pinSvg}
              </svg>
            </div>
          </div>`;
      } else if (q.type === 'drag_drop') {
        const cLabels = ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ'];
        const slotCount = (d.answerSlots || []).length || 3;
        if (!Array.isArray(resp.draft) || resp.draft.length !== slotCount) {
          resp.draft = Array(slotCount).fill(null);
        }
        const activeSlot = resp.activeSlot ?? resp.draft.findIndex(v => v === null);
        pad.innerHTML = `
          <div class="space-y-3">
            <p class="text-xs font-bold text-slate-500">카드를 슬롯으로 드래그하거나, 슬롯 선택 후 기호 카드를 터치해 배치하세요</p>
            <div class="grid grid-cols-3 gap-2.5">
              ${resp.draft.map((cIdx, sIdx) => `
                <div onclick="${locked ? '' : `setActiveDdSlot(${sIdx})`}"
                  ondragover="event.preventDefault()"
                  ondrop="${locked ? '' : `onDropCardToSlot(event, ${sIdx})`}"
                  class="p-3 rounded-xl border-2 text-center cursor-pointer transition ${
                    activeSlot === sIdx && !locked
                      ? 'border-emerald-500 bg-emerald-50'
                      : 'border-dashed border-slate-300 bg-slate-50'
                  }">
                  <span class="block text-[11px] font-bold text-slate-400">슬롯 ${sIdx + 1}</span>
                  <span class="block mt-1 font-extrabold text-base text-slate-800">${cIdx !== null ? `카드 ${cLabels[cIdx]}` : '비어 있음'}</span>
                </div>`).join('')}
            </div>
            <div class="grid grid-cols-4 gap-2">
              ${cLabels.map((lb, cIdx) => `
                <div draggable="${!locked}"
                  ondragstart="event.dataTransfer.setData('text/plain', '${cIdx}')"
                  onclick="${locked ? '' : `tapPlaceCardToSlot(${cIdx})`}"
                  class="py-3 rounded-xl border-2 border-slate-300 bg-white hover:border-indigo-400 text-center font-extrabold text-base text-slate-800 cursor-grab select-none ${locked ? 'opacity-50 cursor-not-allowed' : ''}">
                  카드 ${lb}
                </div>`).join('')}
            </div>
          </div>`;
      } else if (q.type === 'draw') {
        pad.innerHTML = `
          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-slate-500">칠판의 주제를 보고 아래 캔버스에 직접 그리세요</span>
              <button ${disAttr} onclick="clearTabletCanvas()" class="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold disabled:opacity-40">
                <i class="fa-solid fa-eraser mr-1"></i>지우기
              </button>
            </div>
            <div class="rounded-2xl border-2 border-slate-300 bg-white overflow-hidden">
              <canvas id="tablet-draw-canvas" class="draw-pad w-full h-48 block"></canvas>
            </div>
          </div>`;
        setTimeout(() => initTabletDrawCanvas(locked), 0);
      }
    }

    /* --- 태블릿 입력 핸들러 모음 --- */
    function updateDraftText(val) {
      const resp = ensureStudentResponseObj(state.activeTabletStudentId);
      resp.draft = val;
      renderTabletFooterButtons();
    }

    function selectSingleOption(idx) {
      const resp = ensureStudentResponseObj(state.activeTabletStudentId);
      resp.draft = idx;
      renderTabletInputPad(getCurrentQuestion(), resp);
      renderTabletFooterButtons();
    }

    function toggleMultiOption(idx) {
      const resp = ensureStudentResponseObj(state.activeTabletStudentId);
      const arr = Array.isArray(resp.draft) ? [...resp.draft] : [];
      const pos = arr.indexOf(idx);
      if (pos >= 0) arr.splice(pos, 1);
      else arr.push(idx);
      resp.draft = arr;
      renderTabletInputPad(getCurrentQuestion(), resp);
      renderTabletFooterButtons();
    }

    function selectOxOption(ox) {
      const resp = ensureStudentResponseObj(state.activeTabletStudentId);
      resp.draft = ox;
      renderTabletInputPad(getCurrentQuestion(), resp);
      renderTabletFooterButtons();
    }

    function updateFillDraft(idx, val) {
      const resp = ensureStudentResponseObj(state.activeTabletStudentId);
      if (Array.isArray(resp.draft)) resp.draft[idx] = val;
      renderTabletFooterButtons();
    }

    function pushOrderDraft(idx) {
      const resp = ensureStudentResponseObj(state.activeTabletStudentId);
      const arr = Array.isArray(resp.draft) ? [...resp.draft] : [];
      if (!arr.includes(idx)) arr.push(idx);
      resp.draft = arr;
      renderTabletInputPad(getCurrentQuestion(), resp);
      renderTabletFooterButtons();
    }

    function clearOrderDraft() {
      const resp = ensureStudentResponseObj(state.activeTabletStudentId);
      resp.draft = [];
      renderTabletInputPad(getCurrentQuestion(), resp);
      renderTabletFooterButtons();
    }

    function selectMatchPair(lIdx, rIdx) {
      const resp = ensureStudentResponseObj(state.activeTabletStudentId);
      if (Array.isArray(resp.draft)) resp.draft[lIdx] = rIdx;
      renderTabletInputPad(getCurrentQuestion(), resp);
      renderTabletFooterButtons();
    }

    function selectClassifyItem(idx, groupChar) {
      const resp = ensureStudentResponseObj(state.activeTabletStudentId);
      if (Array.isArray(resp.draft)) resp.draft[idx] = groupChar;
      renderTabletInputPad(getCurrentQuestion(), resp);
      renderTabletFooterButtons();
    }

    function onTabletTouchPadClick(e) {
      const box = document.getElementById('tablet-touch-grid');
      if (!box) return;
      const rect = box.getBoundingClientRect();
      const x = Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
      const y = Math.max(0, Math.min(100, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
      const resp = ensureStudentResponseObj(state.activeTabletStudentId);
      resp.draft = { x, y };
      renderTabletInputPad(getCurrentQuestion(), resp);
      renderTabletFooterButtons();
    }

    function setActiveDdSlot(sIdx) {
      const resp = ensureStudentResponseObj(state.activeTabletStudentId);
      resp.activeSlot = sIdx;
      renderTabletInputPad(getCurrentQuestion(), resp);
    }

    function onDropCardToSlot(e, sIdx) {
      e.preventDefault();
      const cIdx = Number(e.dataTransfer.getData('text/plain'));
      if (Number.isNaN(cIdx)) return;
      const resp = ensureStudentResponseObj(state.activeTabletStudentId);
      if (Array.isArray(resp.draft)) {
        resp.draft[sIdx] = cIdx;
        const nextEmpty = resp.draft.findIndex(v => v === null);
        resp.activeSlot = nextEmpty >= 0 ? nextEmpty : sIdx;
      }
      renderTabletInputPad(getCurrentQuestion(), resp);
      renderTabletFooterButtons();
    }

    function tapPlaceCardToSlot(cIdx) {
      const resp = ensureStudentResponseObj(state.activeTabletStudentId);
      if (!Array.isArray(resp.draft)) return;
      let target = resp.activeSlot;
      if (target === undefined || target < 0 || target >= resp.draft.length) {
        target = resp.draft.findIndex(v => v === null);
        if (target < 0) target = 0;
      }
      resp.draft[target] = cIdx;
      const nextEmpty = resp.draft.findIndex(v => v === null);
      resp.activeSlot = nextEmpty >= 0 ? nextEmpty : (target + 1) % resp.draft.length;
      renderTabletInputPad(getCurrentQuestion(), resp);
      renderTabletFooterButtons();
    }

    /* --- 그리기형 캔버스 제어 --- */
    function initTabletDrawCanvas(locked) {
      const canvas = document.getElementById('tablet-draw-canvas');
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(280, Math.floor(rect.width));
      canvas.height = Math.max(180, Math.floor(rect.height));
      const ctx = canvas.getContext('2d');
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#0f172a';

      const resp = ensureStudentResponseObj(state.activeTabletStudentId);
      // 기존에 그린 이미지 복원
      if (resp.draft && resp.draft.dataUrl) {
        const img = new Image();
        img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        img.src = resp.draft.dataUrl;
      }

      if (locked) return;

      let drawing = false;
      const getPos = (ev) => {
        const r = canvas.getBoundingClientRect();
        return { x: ev.clientX - r.left, y: ev.clientY - r.top };
      };

      canvas.onpointerdown = (ev) => {
        drawing = true;
        canvas.setPointerCapture(ev.pointerId);
        const p = getPos(ev);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
      };
      canvas.onpointermove = (ev) => {
        if (!drawing) return;
        const p = getPos(ev);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      };
      canvas.onpointerup = () => {
        if (!drawing) return;
        drawing = false;
        const prevCount = resp.draft?.strokeCount || 0;
        resp.draft = {
          strokeCount: prevCount + 1,
          dataUrl: canvas.toDataURL('image/png')
        };
        renderTabletFooterButtons();
      };
    }

    function clearTabletCanvas() {
      const resp = ensureStudentResponseObj(state.activeTabletStudentId);
      resp.draft = null;
      renderTabletInputPad(getCurrentQuestion(), resp);
      renderTabletFooterButtons();
    }

    /* --- 정답제출 & 정답취소 버튼 활성화 제어 ---
     * - 정답 제출 전: '정답취소' 비활성화, 답안 작성 시 '정답제출' 활성화
     * - 정답 제출 후: '정답제출' 비활성화, '정답취소' 활성화
     * - 카운트다운 종료 또는 정답확인 후: 두 버튼 모두 비활성화
     */
    function renderTabletFooterButtons() {
      const btnSubmit = document.getElementById('btn-tablet-submit');
      const btnCancel = document.getElementById('btn-tablet-cancel');
      if (!btnSubmit || !btnCancel) return;

      if (state.gamePhase !== 'question' || state.timeExpired) {
        btnSubmit.disabled = true;
        btnCancel.disabled = true;
        return;
      }

      const q = getCurrentQuestion();
      const resp = state.responses[state.activeTabletStudentId];

      if (resp && resp.submitted) {
        btnSubmit.disabled = true;
        btnCancel.disabled = false;
      } else {
        btnCancel.disabled = true;
        btnSubmit.disabled = !hasValidDraft(q, resp?.draft);
      }
    }


    function escapeHtml(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

