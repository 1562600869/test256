let currentUser = null;
let allHomeworks = [];
let allSubmissions = [];
let allUsers = [];
let allClasses = [];
let allMistakes = [];
let allNotifications = [];

const API_BASE = '';

async function apiRequest(url, method = 'GET', data = null) {
    const options = {
        method,
        headers: { 'Content-Type': 'application/json' }
    };
    if (data) {
        options.body = JSON.stringify(data);
    }
    const response = await fetch(API_BASE + url, options);
    return response.json();
}

function showPage(pageId) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById(pageId).classList.add('active');
}

function showModal(modalId) {
    document.getElementById(modalId).classList.add('show');
}

function hideModal(modalId) {
    document.getElementById(modalId).classList.remove('show');
}

function getScoreClass(score) {
    if (score === null || score === undefined) return 'pending';
    if (score >= 90) return 'excellent';
    if (score >= 80) return 'good';
    if (score >= 70) return 'medium';
    if (score >= 60) return 'pass';
    return 'fail';
}

function formatDate(dateStr) {
    const date = new Date(dateStr);
    return date.toLocaleString('zh-CN');
}

function isDeadlinePassed(deadlineStr) {
    return new Date() > new Date(deadlineStr);
}

document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    
    const result = await apiRequest('/api/login', 'POST', { username, password });
    if (result.success) {
        currentUser = result.user;
        await loadData();
        
        if (currentUser.role === 'teacher') {
            document.getElementById('teacher-name').textContent = currentUser.name;
            showPage('teacher-page');
            loadTeacherHomeworks();
            loadHomeworkSelects();
        } else if (currentUser.role === 'student') {
            document.getElementById('student-name').textContent = currentUser.name;
            showPage('student-page');
            loadStudentHomeworks();
        } else if (currentUser.role === 'parent') {
            document.getElementById('parent-name').textContent = currentUser.name;
            showPage('parent-page');
            loadParentData();
        }
    } else {
        alert('用户名或密码错误');
    }
});

async function loadData() {
    allHomeworks = await apiRequest('/api/homeworks');
    allSubmissions = await apiRequest('/api/submissions');
    allUsers = await apiRequest('/api/users');
    allClasses = await apiRequest('/api/classes');
    allMistakes = await apiRequest('/api/mistakes');
}

function logout() {
    currentUser = null;
    showPage('login-page');
    document.getElementById('login-form').reset();
}

document.getElementById('logout-btn').addEventListener('click', logout);
document.getElementById('student-logout-btn').addEventListener('click', logout);
document.getElementById('parent-logout-btn').addEventListener('click', logout);

document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        btn.parentElement.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        btn.parentElement.parentElement.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        document.getElementById(tab + '-tab').classList.add('active');
    });
});

document.querySelectorAll('.close').forEach(close => {
    close.addEventListener('click', () => {
        close.closest('.modal').classList.remove('show');
    });
});

document.getElementById('add-homework-btn').addEventListener('click', () => {
    const classSelect = document.getElementById('hw-class');
    classSelect.innerHTML = allClasses.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
    showModal('homework-modal');
});

document.getElementById('homework-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const homework = {
        title: document.getElementById('hw-title').value,
        description: document.getElementById('hw-description').value,
        deadline: document.getElementById('hw-deadline').value,
        subject: document.getElementById('hw-subject').value,
        attachmentUrl: document.getElementById('hw-attachment').value,
        gradingCriteria: document.getElementById('hw-criteria').value,
        classId: parseInt(document.getElementById('hw-class').value),
        teacherId: currentUser.id
    };
    
    await apiRequest('/api/homeworks', 'POST', homework);
    hideModal('homework-modal');
    document.getElementById('homework-form').reset();
    await loadData();
    loadTeacherHomeworks();
    loadHomeworkSelects();
});

function loadTeacherHomeworks() {
    const list = document.getElementById('homeworks-list');
    list.innerHTML = allHomeworks.map(hw => {
        const clazz = allClasses.find(c => c.id === hw.classId);
        const submissions = allSubmissions.filter(s => s.homeworkId === hw.id);
        const passed = isDeadlinePassed(hw.deadline);
        
        return `
            <div class="list-item">
                <h4>${hw.title}</h4>
                <p>${hw.description}</p>
                <div class="meta">
                    <span>科目: ${hw.subject}</span>
                    <span>班级: ${clazz ? clazz.name : '未知'}</span>
                    <span class="${passed ? 'deadline-warning' : 'deadline-ok'}">
                        截止: ${formatDate(hw.deadline)} ${passed ? '(已截止)' : ''}
                    </span>
                    <span>已提交: ${submissions.length}人</span>
                </div>
                <p><small>评分标准: ${hw.gradingCriteria}</small></p>
            </div>
        `;
    }).join('');
}

function loadHomeworkSelects() {
    const gradingSelect = document.getElementById('grading-homework-select');
    const statsSelect = document.getElementById('stats-homework-select');
    const mistakeSelect = document.getElementById('mistake-homework');
    
    const options = allHomeworks.map(hw => `<option value="${hw.id}">${hw.title}</option>`).join('');
    gradingSelect.innerHTML = '<option value="">选择作业</option>' + options;
    statsSelect.innerHTML = '<option value="">选择作业</option>' + options;
    mistakeSelect.innerHTML = '<option value="">选择作业</option>' + options;
}

document.getElementById('grading-homework-select').addEventListener('change', (e) => {
    loadSubmissions(parseInt(e.target.value));
});

function loadSubmissions(homeworkId) {
    const list = document.getElementById('submissions-list');
    const submissions = allSubmissions.filter(s => s.homeworkId === homeworkId);
    
    if (submissions.length === 0) {
        list.innerHTML = '<p style="color: white;">暂无学生提交作业</p>';
        return;
    }
    
    list.innerHTML = submissions.map(sub => {
        const student = allUsers.find(u => u.id === sub.studentId);
        return `
            <div class="list-item">
                <h4>${student ? student.name : '未知学生'}</h4>
                <p><strong>提交内容:</strong> ${sub.content}</p>
                ${sub.attachmentUrl ? `<p><strong>附件:</strong> <a href="${sub.attachmentUrl}" target="_blank">${sub.attachmentUrl}</a></p>` : ''}
                <div class="meta">
                    <span>提交时间: ${formatDate(sub.submittedAt)}</span>
                    ${sub.score !== null ? `<span class="score-badge ${getScoreClass(sub.score)}">${sub.score}分</span>` : '<span>未批改</span>'}
                </div>
                ${sub.comment ? `<p><strong>评语:</strong> ${sub.comment}</p>` : ''}
                <div class="actions">
                    <button class="btn btn-success" onclick="openGradeModal(${sub.id})">批改</button>
                </div>
            </div>
        `;
    }).join('');
}

function openGradeModal(submissionId) {
    const submission = allSubmissions.find(s => s.id === submissionId);
    const student = allUsers.find(u => u.id === submission.studentId);
    const homework = allHomeworks.find(h => h.id === submission.homeworkId);
    
    document.getElementById('grade-submission-id').value = submissionId;
    document.getElementById('grade-submission-info').innerHTML = `
        <p><strong>学生:</strong> ${student ? student.name : '未知'}</p>
        <p><strong>作业:</strong> ${homework ? homework.title : '未知'}</p>
        <p><strong>提交内容:</strong> ${submission.content}</p>
    `;
    
    if (submission.score !== null) {
        document.getElementById('grade-score').value = submission.score;
        document.getElementById('grade-comment').value = submission.comment || '';
    } else {
        document.getElementById('grade-form').reset();
    }
    
    showModal('grade-modal');
}

document.getElementById('grade-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = {
        submissionId: parseInt(document.getElementById('grade-submission-id').value),
        score: parseInt(document.getElementById('grade-score').value),
        comment: document.getElementById('grade-comment').value
    };
    
    await apiRequest('/api/grade', 'POST', data);
    hideModal('grade-modal');
    await loadData();
    
    const selectedHomework = document.getElementById('grading-homework-select').value;
    if (selectedHomework) {
        loadSubmissions(parseInt(selectedHomework));
    }
    loadMistakesList();
});

document.getElementById('batch-grade-btn').addEventListener('click', () => {
    const homeworkId = parseInt(document.getElementById('grading-homework-select').value);
    if (!homeworkId) {
        alert('请先选择作业');
        return;
    }
    
    const homework = allHomeworks.find(h => h.id === homeworkId);
    const submissions = allSubmissions.filter(s => s.homeworkId === homeworkId && s.score === null);
    
    if (submissions.length === 0) {
        alert('该作业没有未批改的提交');
        return;
    }
    
    document.getElementById('batch-grade-info').innerHTML = `<p><strong>作业:</strong> ${homework.title}</p><p>待批改: ${submissions.length}人</p>`;
    
    document.getElementById('batch-students-list').innerHTML = submissions.map(sub => {
        const student = allUsers.find(u => u.id === sub.studentId);
        return `
            <div class="batch-grade-item">
                <span class="student-name">${student ? student.name : '未知'}</span>
                <input type="number" min="0" max="100" placeholder="分数" data-submission="${sub.id}" class="batch-score">
                <textarea placeholder="评语" data-submission="${sub.id}" class="batch-comment" rows="1"></textarea>
            </div>
        `;
    }).join('');
    
    showModal('batch-grade-modal');
});

document.getElementById('confirm-batch-grade').addEventListener('click', async () => {
    const homeworkId = parseInt(document.getElementById('grading-homework-select').value);
    const grades = [];
    
    document.querySelectorAll('.batch-grade-item').forEach(item => {
        const submissionId = item.querySelector('.batch-score').dataset.submission;
        const score = item.querySelector('.batch-score').value;
        const comment = item.querySelector('.batch-comment').value;
        
        if (score) {
            const submission = allSubmissions.find(s => s.id === parseInt(submissionId));
            if (submission) {
                grades.push({
                    student_id: submission.studentId,
                    score: parseInt(score),
                    comment: comment
                });
            }
        }
    });
    
    if (grades.length === 0) {
        alert('请至少填写一个分数');
        return;
    }
    
    const template = {
        '90': document.getElementById('template-90').value,
        '80': document.getElementById('template-80').value,
        '70': document.getElementById('template-70').value,
        '60': document.getElementById('template-60').value,
        '0': document.getElementById('template-0').value
    };
    
    grades.forEach(g => {
        if (!g.comment) {
            if (g.score >= 90) g.comment = template['90'];
            else if (g.score >= 80) g.comment = template['80'];
            else if (g.score >= 70) g.comment = template['70'];
            else if (g.score >= 60) g.comment = template['60'];
            else g.comment = template['0'];
        }
    });
    
    await apiRequest(`/api/homeworks/${homeworkId}/batch-grade`, 'POST', { grades });
    hideModal('batch-grade-modal');
    await loadData();
    loadSubmissions(homeworkId);
});

document.getElementById('stats-homework-select').addEventListener('change', (e) => {
    loadStatistics(parseInt(e.target.value));
});

function loadStatistics(homeworkId) {
    const content = document.getElementById('statistics-content');
    const homework = allHomeworks.find(h => h.id === homeworkId);
    if (!homework) {
        content.innerHTML = '';
        return;
    }
    
    const submissions = allSubmissions.filter(s => s.homeworkId === homeworkId);
    const gradedSubmissions = submissions.filter(s => s.score !== null);
    const students = allUsers.filter(u => u.role === 'student' && u.classId === homework.classId);
    
    const totalStudents = students.length;
    const submittedCount = submissions.length;
    const unsubmittedCount = totalStudents - submittedCount;
    
    let avgScore = 0;
    const distribution = { excellent: 0, good: 0, medium: 0, pass: 0, fail: 0 };
    
    if (gradedSubmissions.length > 0) {
        const totalScore = gradedSubmissions.reduce((sum, s) => sum + s.score, 0);
        avgScore = (totalScore / gradedSubmissions.length).toFixed(1);
        
        gradedSubmissions.forEach(s => {
            if (s.score >= 90) distribution.excellent++;
            else if (s.score >= 80) distribution.good++;
            else if (s.score >= 70) distribution.medium++;
            else if (s.score >= 60) distribution.pass++;
            else distribution.fail++;
        });
    }
    
    const distributionHtml = Object.entries(distribution).map(([key, val]) => {
        const width = gradedSubmissions.length > 0 ? (val / gradedSubmissions.length * 100) : 0;
        return width > 0 ? `<div class="dist-segment ${key}" style="width: ${width}%">${val > 0 ? val : ''}</div>` : '';
    }).join('');
    
    content.innerHTML = `
        <div class="stat-card">
            <h4>基本统计</h4>
            <div class="stat-row"><span class="stat-label">班级总人数</span><span class="stat-value">${totalStudents}人</span></div>
            <div class="stat-row"><span class="stat-label">已提交</span><span class="stat-value">${submittedCount}人</span></div>
            <div class="stat-row"><span class="stat-label">未提交</span><span class="stat-value">${unsubmittedCount}人</span></div>
            <div class="stat-row"><span class="stat-label">已批改</span><span class="stat-value">${gradedSubmissions.length}人</span></div>
            <div class="stat-row"><span class="stat-label">平均分</span><span class="stat-value">${avgScore}分</span></div>
        </div>
        
        <div class="stat-card">
            <h4>分数分布</h4>
            <div class="distribution-bar">${distributionHtml || '<div style="width:100%;text-align:center;color:#999;">暂无数据</div>'}</div>
            <div class="dist-legend">
                <div class="dist-legend-item"><div class="dist-legend-color excellent"></div>优秀(90-100): ${distribution.excellent}人</div>
                <div class="dist-legend-item"><div class="dist-legend-color good"></div>良好(80-89): ${distribution.good}人</div>
                <div class="dist-legend-item"><div class="dist-legend-color medium"></div>中等(70-79): ${distribution.medium}人</div>
                <div class="dist-legend-item"><div class="dist-legend-color pass"></div>及格(60-69): ${distribution.pass}人</div>
                <div class="dist-legend-item"><div class="dist-legend-color fail"></div>不及格(<60): ${distribution.fail}人</div>
            </div>
        </div>
        
        <button class="btn btn-primary export-btn" onclick="exportGrades(${homeworkId})">导出成绩CSV</button>
    `;
}

function exportGrades(homeworkId) {
    window.open(`/api/export-grades?homeworkId=${homeworkId}`, '_blank');
}

document.getElementById('add-mistake-btn').addEventListener('click', () => {
    loadMistakeStudents();
    showModal('mistake-modal');
});

function loadMistakeStudents() {
    const students = allUsers.filter(u => u.role === 'student');
    document.getElementById('mistake-students-list').innerHTML = students.map(s => `
        <div class="checkbox-group">
            <input type="checkbox" id="mistake-student-${s.id}" value="${s.id}">
            <label for="mistake-student-${s.id}">${s.name}</label>
        </div>
    `).join('');
}

document.getElementById('mistake-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const studentIds = Array.from(document.querySelectorAll('#mistake-students-list input:checked')).map(cb => parseInt(cb.value));
    
    if (studentIds.length === 0) {
        alert('请至少选择一个学生');
        return;
    }
    
    const mistake = {
        homeworkId: parseInt(document.getElementById('mistake-homework').value),
        description: document.getElementById('mistake-description').value,
        studentIds
    };
    
    await apiRequest('/api/mistakes', 'POST', mistake);
    hideModal('mistake-modal');
    document.getElementById('mistake-form').reset();
    await loadData();
    loadMistakesList();
});

function loadMistakesList() {
    const list = document.getElementById('mistakes-list');
    list.innerHTML = allMistakes.map(m => {
        const homework = allHomeworks.find(h => h.id === m.homeworkId);
        const students = m.studentIds.map(id => {
            const u = allUsers.find(user => user.id === id);
            return u ? u.name : '未知';
        });
        
        return `
            <div class="list-item">
                <h4>${homework ? homework.title : '未知作业'}</h4>
                <p><strong>错误描述:</strong> ${m.description}</p>
                <div class="mistake-students">
                    <strong>涉及学生:</strong> ${students.map(s => `<span>${s}</span>`).join('')}
                </div>
                <div class="meta">
                    <span>记录时间: ${formatDate(m.createdAt)}</span>
                </div>
            </div>
        `;
    }).join('');
}

function loadStudentHomeworks() {
    const pendingList = document.getElementById('student-homeworks-list');
    const submittedList = document.getElementById('student-submitted-list');
    
    const mySubmissions = allSubmissions.filter(s => s.studentId === currentUser.id);
    const myHomeworkIds = mySubmissions.map(s => s.homeworkId);
    const myClass = allClasses.find(c => c.id === currentUser.classId);
    
    const pendingHomeworks = allHomeworks.filter(h => 
        h.classId === currentUser.classId && !myHomeworkIds.includes(h.id) && !isDeadlinePassed(h.deadline)
    );
    
    pendingList.innerHTML = pendingHomeworks.length === 0 ? 
        '<p style="color: white;">暂无待提交的作业</p>' :
        pendingHomeworks.map(hw => `
            <div class="list-item">
                <h4>${hw.title}</h4>
                <p>${hw.description}</p>
                <div class="meta">
                    <span>科目: ${hw.subject}</span>
                    <span>截止: ${formatDate(hw.deadline)}</span>
                </div>
                <p><small>评分标准: ${hw.gradingCriteria}</small></p>
                ${hw.attachmentUrl ? `<p><strong>附件:</strong> <a href="${hw.attachmentUrl}" target="_blank">${hw.attachmentUrl}</a></p>` : ''}
                <div class="actions">
                    <button class="btn btn-success" onclick="openSubmitModal(${hw.id})">提交作业</button>
                </div>
            </div>
        `).join('');
    
    submittedList.innerHTML = mySubmissions.length === 0 ?
        '<p style="color: white;">暂无已提交的作业</p>' :
        mySubmissions.map(sub => {
            const hw = allHomeworks.find(h => h.id === sub.homeworkId);
            const passed = isDeadlinePassed(hw.deadline);
            return `
                <div class="list-item">
                    <h4>${hw ? hw.title : '未知作业'}</h4>
                    <p><strong>我的提交:</strong> ${sub.content}</p>
                    ${sub.attachmentUrl ? `<p><strong>附件:</strong> <a href="${sub.attachmentUrl}" target="_blank">${sub.attachmentUrl}</a></p>` : ''}
                    <div class="meta">
                        <span>提交时间: ${formatDate(sub.submittedAt)}</span>
                        ${sub.score !== null ? 
                            `<span class="score-badge ${getScoreClass(sub.score)}">${sub.score}分</span>` : 
                            '<span>待批改</span>'}
                    </div>
                    ${sub.comment ? `<p><strong>教师评语:</strong> ${sub.comment}</p>` : ''}
                    ${!passed && sub.score === null ? `
                        <div class="actions">
                            <button class="btn btn-warning" onclick="openSubmitModal(${sub.homeworkId})">修改提交</button>
                        </div>
                    ` : ''}
                </div>
            `;
        }).join('');
    
    loadStudentMistakes();
}

function openSubmitModal(homeworkId) {
    const homework = allHomeworks.find(h => h.id === homeworkId);
    document.getElementById('sub-homework-id').value = homeworkId;
    document.getElementById('submission-homework-info').innerHTML = `
        <p><strong>作业:</strong> ${homework.title}</p>
        <p><strong>描述:</strong> ${homework.description}</p>
        <p><strong>截止时间:</strong> ${formatDate(homework.deadline)}</p>
    `;
    
    const existing = allSubmissions.find(s => s.homeworkId === homeworkId && s.studentId === currentUser.id);
    if (existing) {
        document.getElementById('sub-content').value = existing.content;
        document.getElementById('sub-attachment').value = existing.attachmentUrl || '';
    } else {
        document.getElementById('submission-form').reset();
    }
    
    showModal('submission-modal');
}

document.getElementById('submission-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = {
        homeworkId: parseInt(document.getElementById('sub-homework-id').value),
        studentId: currentUser.id,
        content: document.getElementById('sub-content').value,
        attachmentUrl: document.getElementById('sub-attachment').value
    };
    
    const result = await apiRequest('/api/submissions', 'POST', data);
    if (result.success) {
        hideModal('submission-modal');
        await loadData();
        loadStudentHomeworks();
    } else {
        alert(result.message);
    }
});

function loadStudentMistakes() {
    const list = document.getElementById('student-mistakes-list');
    const myMistakes = allMistakes.filter(m => m.studentIds.includes(currentUser.id));
    
    list.innerHTML = myMistakes.length === 0 ?
        '<p style="color: white;">暂无错题记录</p>' :
        myMistakes.map(m => {
            const homework = allHomeworks.find(h => h.id === m.homeworkId);
            return `
                <div class="list-item">
                    <h4>${homework ? homework.title : '未知作业'}</h4>
                    <p><strong>典型错误:</strong> ${m.description}</p>
                    <div class="meta">
                        <span>记录时间: ${formatDate(m.createdAt)}</span>
                    </div>
                </div>
            `;
        }).join('');
}

async function loadParentData() {
    const child = allUsers.find(u => u.id === currentUser.childId);
    if (!child) return;
    
    const childSubmissions = allSubmissions.filter(s => s.studentId === child.id);
    const childHomeworks = allHomeworks.filter(h => h.classId === child.classId);
    
    const list = document.getElementById('child-homeworks-list');
    list.innerHTML = childHomeworks.length === 0 ?
        '<p style="color: white;">暂无作业记录</p>' :
        childHomeworks.map(hw => {
            const submission = childSubmissions.find(s => s.homeworkId === hw.id);
            const passed = isDeadlinePassed(hw.deadline);
            
            return `
                <div class="list-item">
                    <h4>${hw.title}</h4>
                    <p>${hw.description}</p>
                    <div class="meta">
                        <span>科目: ${hw.subject}</span>
                        <span class="${passed ? 'deadline-warning' : 'deadline-ok'}">
                            截止: ${formatDate(hw.deadline)}
                        </span>
                    </div>
                    <p>
                        <strong>提交状态:</strong> 
                        ${submission ? '已提交' : '<span class="deadline-warning">未提交</span>'}
                    </p>
                    ${submission ? `
                        <p><strong>提交内容:</strong> ${submission.content}</p>
                        <p><strong>提交时间:</strong> ${formatDate(submission.submittedAt)}</p>
                        ${submission.score !== null ? 
                            `<p><strong>成绩:</strong> <span class="score-badge ${getScoreClass(submission.score)}">${submission.score}分</span></p>` : ''}
                        ${submission.comment ? `<p><strong>教师评语:</strong> ${submission.comment}</p>` : ''}
                    ` : ''}
                </div>
            `;
        }).join('');
    
    await loadNotifications();
}

async function loadNotifications() {
    const unreadNotifications = await apiRequest(`/parent/notifications?userId=${currentUser.id}`);
    allNotifications = await apiRequest(`/api/notifications?userId=${currentUser.id}`);
    
    const banner = document.getElementById('notification-banner');
    if (unreadNotifications.length > 0) {
        banner.classList.add('show');
        document.getElementById('notification-text').textContent = 
            `您有${unreadNotifications.length}条新通知，请查看！`;
    } else {
        banner.classList.remove('show');
    }
    
    const list = document.getElementById('notifications-list');
    list.innerHTML = allNotifications.length === 0 ?
        '<p style="color: white;">暂无通知</p>' :
        allNotifications.map(n => `
            <div class="list-item" style="${!n.read ? 'border-left: 4px solid #ffc107;' : ''}">
                <p>${n.message}</p>
                <div class="meta">
                    <span>${formatDate(n.createdAt)}</span>
                </div>
                ${!n.read ? `
                    <div class="actions">
                        <button class="btn btn-info" onclick="markAsRead(${n.id})">标记已读</button>
                    </div>
                ` : ''}
            </div>
        `).join('');
}

async function markAsRead(notificationId) {
    await apiRequest(`/parent/notifications/${notificationId}/read`, 'POST', {});
    await loadNotifications();
}

loadMistakesList();
