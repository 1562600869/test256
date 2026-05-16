#!/usr/bin/env python3
import json
import os
import csv
import io
import re
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlparse
from datetime import datetime

DATA_FILE = 'data.json'

def load_data():
    if os.path.exists(DATA_FILE):
        with open(DATA_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    return {
        'users': [
            {'id': 1, 'username': 'teacher1', 'password': '123456', 'role': 'teacher', 'name': '张老师'},
            {'id': 2, 'username': 'student1', 'password': '123456', 'role': 'student', 'name': '小明', 'classId': 1, 'parentId': 4},
            {'id': 3, 'username': 'student2', 'password': '123456', 'role': 'student', 'name': '小红', 'classId': 1, 'parentId': 5},
            {'id': 4, 'username': 'parent1', 'password': '123456', 'role': 'parent', 'name': '小明爸爸', 'childId': 2},
            {'id': 5, 'username': 'parent2', 'password': '123456', 'role': 'parent', 'name': '小红妈妈', 'childId': 3}
        ],
        'classes': [
            {'id': 1, 'name': '高一(1)班', 'teacherId': 1}
        ],
        'homeworks': [],
        'submissions': [],
        'mistakes': [],
        'notifications': []
    }

def save_data(data):
    with open(DATA_FILE, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

class Handler(BaseHTTPRequestHandler):
    def send_json(self, data, status=200):
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()
        self.wfile.write(json.dumps(data, ensure_ascii=False).encode('utf-8'))

    def send_file(self, filepath, content_type):
        if os.path.exists(filepath):
            self.send_response(200)
            self.send_header('Content-Type', content_type)
            self.end_headers()
            with open(filepath, 'rb') as f:
                self.wfile.write(f.read())
        else:
            self.send_response(404)
            self.end_headers()

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        
        if path == '/' or path == '/index.html':
            self.send_file('index.html', 'text/html; charset=utf-8')
        elif path == '/style.css':
            self.send_file('style.css', 'text/css; charset=utf-8')
        elif path == '/app.js':
            self.send_file('app.js', 'application/javascript; charset=utf-8')
        elif path.startswith('/api/') or path.startswith('/parent/'):
            self.handle_api_get(path, parsed)
        else:
            self.send_response(404)
            self.end_headers()

    def handle_api_get(self, path, parsed):
        data = load_data()
        query = parse_qs(parsed.query)
        
        if path == '/api/users':
            self.send_json(data['users'])
        elif path == '/api/classes':
            self.send_json(data['classes'])
        elif path == '/api/homeworks':
            self.send_json(data['homeworks'])
        elif path == '/api/submissions':
            self.send_json(data['submissions'])
        elif path == '/api/mistakes':
            self.send_json(data['mistakes'])
        elif path == '/api/notifications':
            userId = int(query.get('userId', [0])[0])
            user_notifications = [n for n in data['notifications'] if n['userId'] == userId]
            self.send_json(user_notifications)
        elif path == '/parent/notifications':
            userId = int(query.get('userId', [0])[0])
            unread_notifications = [n for n in data['notifications'] if n['userId'] == userId and not n['read']]
            self.send_json(unread_notifications)
        elif path == '/api/export-grades':
            homeworkId = int(query.get('homeworkId', [0])[0])
            homework = next((h for h in data['homeworks'] if h['id'] == homeworkId), None)
            if not homework:
                self.send_json({'error': '作业不存在'}, 404)
                return
            
            submissions = [s for s in data['submissions'] if s['homeworkId'] == homeworkId]
            students = [u for u in data['users'] if u['role'] == 'student']
            
            output = io.StringIO()
            writer = csv.writer(output)
            writer.writerow(['学生姓名', '提交状态', '分数', '评语', '提交时间'])
            
            for student in students:
                submission = next((s for s in submissions if s['studentId'] == student['id']), None)
                if submission:
                    writer.writerow([
                        student['name'],
                        '已提交',
                        submission.get('score', ''),
                        submission.get('comment', ''),
                        submission.get('submittedAt', '')
                    ])
                else:
                    writer.writerow([student['name'], '未提交', '', '', ''])
            
            self.send_response(200)
            self.send_header('Content-Type', 'text/csv; charset=utf-8')
            self.send_header('Content-Disposition', f'attachment; filename="grades_{homeworkId}.csv"')
            self.end_headers()
            self.wfile.write(output.getvalue().encode('utf-8-sig'))
        else:
            self.send_json({'error': 'Not found'}, 404)

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path
        
        content_length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(content_length).decode('utf-8')
        data = json.loads(body) if body else {}
        
        self.handle_api_post(path, data)

    def handle_api_post(self, path, body):
        data = load_data()
        
        if path == '/api/login':
            user = next((u for u in data['users'] if u['username'] == body['username'] and u['password'] == body['password']), None)
            if user:
                self.send_json({'success': True, 'user': user})
            else:
                self.send_json({'success': False, 'message': '用户名或密码错误'})
        
        elif path == '/api/homeworks':
            new_id = max([h['id'] for h in data['homeworks']], default=0) + 1
            homework = {
                'id': new_id,
                'title': body['title'],
                'description': body['description'],
                'deadline': body['deadline'],
                'subject': body['subject'],
                'attachmentUrl': body.get('attachmentUrl', ''),
                'gradingCriteria': body['gradingCriteria'],
                'classId': body['classId'],
                'teacherId': body['teacherId'],
                'createdAt': datetime.now().isoformat()
            }
            data['homeworks'].append(homework)
            save_data(data)
            self.send_json(homework)
        
        elif path == '/api/submissions':
            homework = next((h for h in data['homeworks'] if h['id'] == body['homeworkId']), None)
            if not homework:
                self.send_json({'success': False, 'message': '作业不存在'}, 404)
                return
            
            now = datetime.now()
            deadline = datetime.fromisoformat(homework['deadline'].replace('Z', '+00:00')) if 'Z' in homework['deadline'] else datetime.fromisoformat(homework['deadline'])
            
            existing = next((s for s in data['submissions'] if s['homeworkId'] == body['homeworkId'] and s['studentId'] == body['studentId']), None)
            
            if existing:
                if now > deadline:
                    self.send_json({'success': False, 'message': '已截止，不能修改提交'}, 400)
                    return
                existing['content'] = body['content']
                existing['attachmentUrl'] = body.get('attachmentUrl', '')
                existing['submittedAt'] = now.isoformat()
                submission = existing
            else:
                if now > deadline:
                    self.send_json({'success': False, 'message': '已截止，不能提交作业'}, 400)
                    return
                new_id = max([s['id'] for s in data['submissions']], default=0) + 1
                submission = {
                    'id': new_id,
                    'homeworkId': body['homeworkId'],
                    'studentId': body['studentId'],
                    'content': body['content'],
                    'attachmentUrl': body.get('attachmentUrl', ''),
                    'submittedAt': now.isoformat(),
                    'score': None,
                    'comment': None,
                    'gradedAt': None
                }
                data['submissions'].append(submission)
                
                student = next((u for u in data['users'] if u['id'] == body['studentId']), None)
                if student and student.get('parentId'):
                    notification = {
                        'id': max([n['id'] for n in data['notifications']], default=0) + 1,
                        'userId': student['parentId'],
                        'message': f'您的孩子{student["name"]}已提交作业',
                        'read': False,
                        'createdAt': now.isoformat()
                    }
                    data['notifications'].append(notification)
            
            save_data(data)
            self.send_json({'success': True, 'submission': submission})
        
        elif path == '/api/grade':
            submission = next((s for s in data['submissions'] if s['id'] == body['submissionId']), None)
            if submission:
                submission['score'] = body['score']
                submission['comment'] = body['comment']
                submission['gradedAt'] = datetime.now().isoformat()
                
                student = next((u for u in data['users'] if u['id'] == submission['studentId']), None)
                if student and student.get('parentId'):
                    notification = {
                        'id': max([n['id'] for n in data['notifications']], default=0) + 1,
                        'userId': student['parentId'],
                        'message': f'您的孩子{student["name"]}的作业已批改',
                        'read': False,
                        'createdAt': datetime.now().isoformat()
                    }
                    data['notifications'].append(notification)
                
                save_data(data)
                self.send_json(submission)
            else:
                self.send_json({'error': '提交记录不存在'}, 404)
        
        elif re.match(r'^/api/homeworks/\d+/batch-grade$', path):
            homeworkId = int(re.search(r'/api/homeworks/(\d+)/batch-grade', path).group(1))
            homework = next((h for h in data['homeworks'] if h['id'] == homeworkId), None)
            if not homework:
                self.send_json({'error': '作业不存在'}, 404)
                return
            
            grades = body.get('grades', [])
            now = datetime.now()
            
            for grade_item in grades:
                student_id = grade_item.get('student_id')
                score = grade_item.get('score')
                comment = grade_item.get('comment', '')
                
                submission = next((s for s in data['submissions'] if s['homeworkId'] == homeworkId and s['studentId'] == student_id), None)
                if submission:
                    submission['score'] = score
                    submission['comment'] = comment
                    submission['gradedAt'] = now.isoformat()
                    
                    student = next((u for u in data['users'] if u['id'] == student_id), None)
                    if student and student.get('parentId'):
                        notification = {
                            'id': max([n['id'] for n in data['notifications']], default=0) + 1,
                            'userId': student['parentId'],
                            'message': f'您的孩子{student["name"]}的作业已批改',
                            'read': False,
                            'createdAt': now.isoformat()
                        }
                        data['notifications'].append(notification)
            
            save_data(data)
            self.send_json({'success': True, 'updated_count': len(grades)})
        
        elif path == '/api/mistakes':
            new_id = max([m['id'] for m in data['mistakes']], default=0) + 1
            mistake = {
                'id': new_id,
                'homeworkId': body['homeworkId'],
                'description': body['description'],
                'studentIds': body['studentIds'],
                'createdAt': datetime.now().isoformat()
            }
            data['mistakes'].append(mistake)
            save_data(data)
            self.send_json(mistake)
        
        elif path == '/api/notifications/read':
            notification = next((n for n in data['notifications'] if n['id'] == body['id']), None)
            if notification:
                notification['read'] = True
                save_data(data)
            self.send_json({'success': True})
        
        elif re.match(r'^/parent/notifications/\d+/read$', path):
            notification_id = int(re.search(r'/parent/notifications/(\d+)/read', path).group(1))
            notification = next((n for n in data['notifications'] if n['id'] == notification_id), None)
            if notification:
                notification['read'] = True
                save_data(data)
                self.send_json({'success': True})
            else:
                self.send_json({'error': '通知不存在'}, 404)
        
        else:
            self.send_json({'error': 'Not found'}, 404)

if __name__ == '__main__':
    print('服务器启动在 http://localhost:8080')
    print('测试账号:')
    print('  教师: teacher1 / 123456')
    print('  学生: student1 / 123456')
    print('  家长: parent1 / 123456')
    server = HTTPServer(('localhost', 8080), Handler)
    server.serve_forever()
