const QUIZ_SIZE = 20;
const STORAGE_PREFIX = 'quiz_profile_';

let allQuestions = [];
let currentStudentId = '';
let currentProfile = null;

// Current quiz session state
let sessionQuestions = [];
let sessionMode = 'random'; // 'random' | 'wrong'
let currentIndex = 0;
let sessionCorrect = 0;
let sessionWrongItems = [];
let currentDisplayMap = {}; // originalKey -> displayedKey ('A'|'B'|'C'|'D')

// DOM Elements
const studentBar = document.getElementById('student-bar');
const currentStudentEl = document.getElementById('current-student-id');
const switchStudentBtn = document.getElementById('switch-student-btn');

const loginView = document.getElementById('login-view');
const loginForm = document.getElementById('login-form');
const studentIdInput = document.getElementById('student-id-input');

const dashboardView = document.getElementById('dashboard-view');
const statUniqueEl = document.getElementById('stat-unique');
const statTotalEl = document.getElementById('stat-total');
const statCorrectEl = document.getElementById('stat-correct');
const statWrongEl = document.getElementById('stat-wrong');
const statAccuracyEl = document.getElementById('stat-accuracy');
const wrongBankCountEl = document.getElementById('wrong-bank-count');
const startRandomBtn = document.getElementById('start-random-btn');
const startWrongBtn = document.getElementById('start-wrong-btn');
const resetRecordBtn = document.getElementById('reset-record-btn');

const quizView = document.getElementById('quiz-view');
const quizModeLabel = document.getElementById('quiz-mode-label');
const quizProgress = document.getElementById('quiz-progress');
const quizProgressBar = document.getElementById('quiz-progress-bar');
const quitQuizBtn = document.getElementById('quit-quiz-btn');
const questionIdEl = document.getElementById('question-id');
const questionContentEl = document.getElementById('question-content');
const optionsListEl = document.getElementById('options-list');
const feedbackBox = document.getElementById('feedback-box');
const feedbackText = document.getElementById('feedback-text');
const nextQuestionBtn = document.getElementById('next-question-btn');

const resultView = document.getElementById('result-view');
const resultCorrectCount = document.getElementById('result-correct-count');
const resultTotalCount = document.getElementById('result-total-count');
const resultSummary = document.getElementById('result-summary');
const retryRandomBtn = document.getElementById('retry-random-btn');
const retryWrongBtn = document.getElementById('retry-wrong-btn');
const backDashboardBtn = document.getElementById('back-dashboard-btn');
const sessionWrongList = document.getElementById('session-wrong-list');
const sessionWrongItemsEl = document.getElementById('session-wrong-items');

// Initialize
async function init() {
  if (Array.isArray(window.QUESTIONS_DATA)) {
    allQuestions = window.QUESTIONS_DATA;
  } else {
    try {
      const res = await fetch('data/questions.json');
      if (!res.ok) throw new Error('無法載入題庫');
      allQuestions = await res.json();
    } catch (err) {
      alert('載入題庫失敗，請確認 data/questions.json 是否存在。');
      console.error(err);
    }
  }

  const savedId = localStorage.getItem('quiz_last_student_id');
  if (savedId) {
    loginStudent(savedId);
  }
}

function loadProfile(studentId) {
  const raw = localStorage.getItem(STORAGE_PREFIX + studentId);
  if (raw) {
    try {
      return JSON.parse(raw);
    } catch {
      // fallback
    }
  }
  return {
    totalAnswered: 0,
    totalCorrect: 0,
    totalWrong: 0,
    wrongIds: [],
    answeredIds: [],
  };
}

function saveProfile() {
  if (!currentStudentId || !currentProfile) return;
  localStorage.setItem(STORAGE_PREFIX + currentStudentId, JSON.stringify(currentProfile));
}

function showView(view) {
  loginView.classList.add('hidden');
  dashboardView.classList.add('hidden');
  quizView.classList.add('hidden');
  resultView.classList.add('hidden');
  view.classList.remove('hidden');
}

function loginStudent(studentId) {
  currentStudentId = studentId.trim();
  if (!currentStudentId) return;
  localStorage.setItem('quiz_last_student_id', currentStudentId);
  currentProfile = loadProfile(currentStudentId);

  currentStudentEl.textContent = currentStudentId;
  studentBar.classList.remove('hidden');
  renderDashboard();
  showView(dashboardView);
}

function renderDashboard() {
  const { totalAnswered, totalCorrect, totalWrong, wrongIds, answeredIds = [] } = currentProfile;
  const totalBank = allQuestions.length || 281;
  statUniqueEl.textContent = `${answeredIds.length} / ${totalBank}`;
  statTotalEl.textContent = totalAnswered;
  statCorrectEl.textContent = totalCorrect;
  statWrongEl.textContent = totalWrong;
  const acc = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;
  statAccuracyEl.textContent = `${acc}%`;

  wrongBankCountEl.textContent = wrongIds.length;
  startWrongBtn.disabled = wrongIds.length === 0;
  startWrongBtn.textContent =
    wrongIds.length > 0
      ? `錯題重刷（${Math.min(wrongIds.length, QUIZ_SIZE)} 題）`
      : '目前沒有錯題';
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function startQuiz(mode) {
  if (allQuestions.length === 0) return;
  sessionMode = mode;

  if (mode === 'random') {
    sessionQuestions = shuffle(allQuestions).slice(0, QUIZ_SIZE);
    quizModeLabel.textContent = '隨機刷題';
  } else {
    const wrongSet = new Set(currentProfile.wrongIds);
    const pool = allQuestions.filter((q) => wrongSet.has(q.id));
    if (pool.length === 0) {
      alert('目前沒有錯題可以重刷！');
      return;
    }
    sessionQuestions = shuffle(pool).slice(0, QUIZ_SIZE);
    quizModeLabel.textContent = '錯題重刷';
  }

  currentIndex = 0;
  sessionCorrect = 0;
  sessionWrongItems = [];

  showView(quizView);
  renderQuestion();
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatRichText(text) {
  const escaped = escapeHtml(text);
  return escaped.replace(/\[\[IMG:(images\/[^\]]+)\]\]/g, (_, path) => {
    return `<img src="${path}" alt="題目圖片" loading="lazy" />`;
  });
}

function renderQuestion() {
  const q = sessionQuestions[currentIndex];
  const total = sessionQuestions.length;

  quizProgress.textContent = `第 ${currentIndex + 1} / ${total} 題`;
  quizProgressBar.style.width = `${((currentIndex + 1) / total) * 100}%`;
  questionIdEl.textContent = q.id;
  questionContentEl.innerHTML = formatRichText(q.question);

  feedbackBox.classList.add('hidden');
  optionsListEl.innerHTML = '';

  const displayKeys = ['A', 'B', 'C', 'D'];
  const shuffledOrigKeys = shuffle(displayKeys);
  currentDisplayMap = {};

  shuffledOrigKeys.forEach((origKey, idx) => {
    const dispKey = displayKeys[idx];
    currentDisplayMap[origKey] = dispKey;
    const btn = document.createElement('button');
    btn.className = 'option-btn';
    btn.dataset.key = origKey;
    btn.innerHTML = `<span class="option-key">(${dispKey})</span><span>${formatRichText(q.options[origKey] || '')}</span>`;
    btn.addEventListener('click', () => handleAnswer(origKey));
    optionsListEl.appendChild(btn);
  });

  nextQuestionBtn.textContent = currentIndex === total - 1 ? '查看結算' : '下一題';
}

function handleAnswer(selectedKey) {
  const q = sessionQuestions[currentIndex];
  const isCorrect = selectedKey === q.answer;

  // Disable all options and highlight
  const buttons = optionsListEl.querySelectorAll('.option-btn');
  buttons.forEach((btn) => {
    btn.disabled = true;
    const key = btn.dataset.key;
    if (key === q.answer) {
      btn.classList.add('correct');
    } else if (key === selectedKey && !isCorrect) {
      btn.classList.add('wrong');
    }
  });

  // Update profile stats
  currentProfile.totalAnswered += 1;
  if (!Array.isArray(currentProfile.answeredIds)) {
    currentProfile.answeredIds = [];
  }
  if (!currentProfile.answeredIds.includes(q.id)) {
    currentProfile.answeredIds.push(q.id);
  }
  if (isCorrect) {
    currentProfile.totalCorrect += 1;
    sessionCorrect += 1;
    if (sessionMode === 'wrong') {
      currentProfile.wrongIds = currentProfile.wrongIds.filter((id) => id !== q.id);
    }
  } else {
    currentProfile.totalWrong += 1;
    if (!currentProfile.wrongIds.includes(q.id)) {
      currentProfile.wrongIds.push(q.id);
    }
    sessionWrongItems.push({ question: q, selected: selectedKey });
  }
  saveProfile();

  // Show feedback
  const dispAnswer = currentDisplayMap[q.answer] || q.answer;
  feedbackBox.classList.remove('hidden');
  feedbackText.className = `feedback-text ${isCorrect ? 'is-correct' : 'is-wrong'}`;
  feedbackText.textContent = isCorrect
    ? '答對了！'
    : `答錯了，正確答案是 (${dispAnswer})`;
}

function showResult() {
  const total = sessionQuestions.length;
  resultCorrectCount.textContent = sessionCorrect;
  resultTotalCount.textContent = total;
  const pct = Math.round((sessionCorrect / total) * 100);
  resultSummary.textContent = `學號 ${currentStudentId} 本次正確率為 ${pct}%，目前錯題本共有 ${currentProfile.wrongIds.length} 題。`;

  retryWrongBtn.disabled = currentProfile.wrongIds.length === 0;

  if (sessionWrongItems.length > 0) {
    sessionWrongList.classList.remove('hidden');
    sessionWrongItemsEl.innerHTML = '';
    sessionWrongItems.forEach(({ question, selected }) => {
      const li = document.createElement('li');
      li.innerHTML = `
        <div><strong>題號 #${question.id}</strong>：${formatRichText(question.question)}</div>
        <div style="margin-top:4px; color:#dc2626;">你的答案：(${selected})　｜　<span style="color:#16a34a;">正確答案：(${question.answer})</span></div>
      `;
      sessionWrongItemsEl.appendChild(li);
    });
  } else {
    sessionWrongList.classList.add('hidden');
  }

  showView(resultView);
}

// Event Listeners
loginForm.addEventListener('submit', (e) => {
  e.preventDefault();
  loginStudent(studentIdInput.value);
});

switchStudentBtn.addEventListener('click', () => {
  studentIdInput.value = '';
  studentBar.classList.add('hidden');
  showView(loginView);
});

startRandomBtn.addEventListener('click', () => startQuiz('random'));
startWrongBtn.addEventListener('click', () => startQuiz('wrong'));

resetRecordBtn.addEventListener('click', () => {
  if (confirm(`確定要清除學號「${currentStudentId}」的所有作答紀錄與錯題本嗎？`)) {
    currentProfile = { totalAnswered: 0, totalCorrect: 0, totalWrong: 0, wrongIds: [], answeredIds: [] };
    saveProfile();
    renderDashboard();
  }
});

nextQuestionBtn.addEventListener('click', () => {
  if (currentIndex < sessionQuestions.length - 1) {
    currentIndex += 1;
    renderQuestion();
  } else {
    showResult();
  }
});

quitQuizBtn.addEventListener('click', () => {
  renderDashboard();
  showView(dashboardView);
});

retryRandomBtn.addEventListener('click', () => startQuiz('random'));
retryWrongBtn.addEventListener('click', () => startQuiz('wrong'));
backDashboardBtn.addEventListener('click', () => {
  renderDashboard();
  showView(dashboardView);
});

init();
