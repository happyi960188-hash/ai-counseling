# AI 마음 상담소

## 파일 구조
- public/index.html : 학생 화면
- server.js : OpenAI API 연결 서버
- package.json : Node.js 설정
- .env.example : 환경변수 예시

## 내 컴퓨터에서 시험
1. Node.js 설치
2. 이 폴더에서 `npm install`
3. `.env.example`을 복사해 `.env`로 이름 변경
4. `.env`의 OPENAI_API_KEY 값 입력
5. `npm start`
6. 브라우저에서 `http://localhost:3000`

## 공개 웹주소로 배포
Node.js 웹 서비스를 지원하는 호스팅에 이 프로젝트를 올립니다.
배포 서비스의 환경변수에 `OPENAI_API_KEY`와 `OPENAI_MODEL`을 등록합니다.
API 키는 public/index.html에 절대 넣지 마세요.

## 수업 전 확인
- 4개 주제를 각각 여러 번 테스트하세요.
- 동시 접속 인원과 API 사용 한도를 확인하세요.
- 학생에게 이름, 전화번호, 주소, 학교명 등 개인정보를 입력하지 않도록 안내하세요.
- 실제 위기 상담 서비스가 아니라 수업용 생각 정리 활동임을 안내하세요.
