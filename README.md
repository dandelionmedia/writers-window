# 작가의 창 (Writer's Window) 홈페이지

HTML, CSS, JavaScript로 만든 정적 홈페이지입니다. `content` 폴더의 내용을 고치고 `build.bat`을 더블 클릭하면 모든 페이지가 다시 만들어집니다. 따로 설치하는 패키지는 없고 [Node.js](https://nodejs.org) 18 이상만 있으면 됩니다.

## 실행

`index.html`을 더블 클릭하면 바로 볼 수 있습니다. 인터넷에 연결되어 있어야 글꼴이 제대로 나옵니다.

## 구조

| 위치 | 내용 |
| --- | --- |
| `content/` | **고치는 곳.** 도서, 작가, 교육, 글, 질문, 기본 정보 |
| `images/` | **고치는 곳.** 표지, 작가 사진, 로고, 공유 이미지 |
| `css/site.css` | 디자인. 맨 위의 색 다섯 가지를 바꾸면 전체에 적용됩니다 |
| `js/` | 메뉴와 도서 분류(`site.js`), 메인 슬라이드(`slides.js`), 신청 양식(`form.js`) |
| `build.mjs`, `build.bat` | 페이지를 만드는 프로그램. 메뉴와 페이지 문구도 `build.mjs`에 있습니다 |
| `apps-script/` | 신청을 구글 시트에 저장하는 프로그램과 설정 방법 |
| `index.html`, `about/`, `books/` 등 | 만들어진 페이지. **직접 고치면 다음에 만들 때 사라집니다** |

페이지 주소: `/`, `/about/`, `/books/`, `/authors/`, `/publishing/`, `/academy/`, `/academy/apply/`, `/challenge/`, `/challenge/notice/`, `/challenge/log/`, `/community/`, `/community/board/`, `/contact/`, `/submit/`, `/privacy/`. 예전 주소 `contact.html`, `privacy.html`은 새 주소로 이동합니다.

## 내용 고치기

1. `content` 폴더의 파일을 메모장으로 엽니다.
2. 큰따옴표 안의 글만 고치고 저장합니다. 항목을 추가할 때는 비슷한 항목을 `{`부터 `}`까지 복사하고, 항목 사이에 쉼표를 넣습니다.
3. `build.bat`을 더블 클릭합니다. 쉼표가 빠졌거나 사진 파일이 없으면 어디가 잘못됐는지 알려주고 멈춥니다.

| 파일 | 고칠 내용 |
| --- | --- |
| `challenge.json` | 실행독서챌린지. 회비와 결제 주소, 결제 기간 예시(`payExamples`), 공지(`notices`), 본문이 있는 독서기록(`reviews`), 달마다 읽은 책(`logs`). 새 항목은 맨 앞에 넣습니다 |
| `books.json` | 도서. `formats`는 `전자책`, `종이책`. `isNew`가 `true`면 신간. `author`에는 작가의 `slug`. 구매 링크는 `buy` |
| `authors.json` | 작가. `photo`에 사진 파일 이름을 넣으면 이름판 대신 사진이 나옵니다. 인터뷰 주소는 `interview`. `profile`을 넣으면 소개글(`about`)과 이력(`career`)이 보이고, 현재 활동·학력·자격·관심 분야·함께 쓴 책·좌우명·집필 계획은 적은 것만 보입니다(김진아, 김용연 작가 참고) |
| `courses.json` | 교육. `target`(대상), `schedule`(일정), `teacher`(강사), `price`(수강료)는 채우면 화면에 나옵니다. `status`를 `모집 중`으로 바꾸면 안내와 버튼 문구가 신청용으로 바뀝니다 |
| `posts.json` | 공지사항과 출판 이야기. `type`은 둘 중 하나, `public`이 `false`면 공개하지 않습니다. 본문에서 `## `는 소제목, `- `는 목록입니다 |
| `drafts.json` | 공개 전 글 초안(깃허브에는 올라가지 않음). `drafts` 폴더에서 미리 보고, 공개할 글은 `posts.json`으로 옮겨 `public`을 `true`로 바꿉니다 |
| `faq.json` | 자주 묻는 질문 |
| `services.json` | 출판 서비스와 절차 |
| `site.json` | 도메인, 접수 주소, 이메일, 사업자 정보, 연혁, 관련 사이트 |

`slug`는 주소에 쓰는 이름입니다. 영문 소문자, 숫자, `-`만 쓰고, 공개한 뒤에는 바꾸지 마세요.

화면 맨 아래(푸터)의 패밀리 브랜드, 전화, 사업자 정보, 마지막 업데이트 날짜는 `site.json`의 `footer`에서 고칩니다. 내용을 고친 날 `updated`도 바꿔 주세요.

출판사 소개 화면에 사업자 정보를 따로 보이려면 확인된 내용만 이렇게 넣습니다: `"business": [{ "name": "사업자등록번호", "value": "..." }]`

첫 화면의 책 사진(`images/scene/books.webp`, `books-m.webp`)은 표지 세 권을 놓고 미리 만든 그림입니다. 새 책을 등록해도 이 그림은 자동으로 바뀌지 않습니다. 바꾸려면 `tools/scene`의 도구로 다시 만들고 책을 누르는 위치를 `content/hero.json`에 적습니다. 나머지 도서 목록은 자동으로 바뀝니다.

사진을 바꿀 때는 `images`에 새 파일을 넣고 `content`의 파일 이름을 고칩니다. 표지는 너비 800픽셀을 권합니다. `coverW`, `coverH`에는 실제 크기를 적습니다. `images/small`에는 빨리 열리도록 줄인 이미지가 있습니다. 원본을 바꾸면 자동으로 새 원본이 보입니다. 책을 공유할 때 보이는 이미지는 `images/share-책slug.jpg`(1200×630)이고, 없으면 기본 `share.jpg`를 씁니다.

### 나중에 채울 칸

- `content/site.json`의 `kakaoChat`: 카카오톡 채널 주소를 적으면 상담 버튼이 나타납니다.
- `content/reviews.json`: 공개에 동의한 수강 후기. `{"text": "후기", "by": "이름"}`
- `content/books.json`의 `quotes`: 책 속 문장 목록. 적으면 도서 페이지에 보입니다.

## 신청 양식 연결

출판 상담, 원고 투고, 교육 신청 양식은 `site.json`의 `endpoint`가 비어 있는 동안 아무것도 전송하거나 저장하지 않으며, 화면에도 그렇게 표시합니다. `apps-script/설정방법.md`대로 구글 시트를 연결하고 주소를 넣은 뒤 `build.bat`을 실행하면 접수가 열립니다. 원고 파일 첨부는 받지 않습니다.

접수를 열기 전에 개인정보 보관 기간(지금은 1년)과 공개 이메일을 확인하세요.

## 자유게시판

글은 신청 양식과 같은 구글 시트의 "자유게시판" 탭에 저장합니다. `site.json`의 `boardEndpoint`에 웹 앱 주소를 넣고 `build.bat`을 실행하면 열립니다. 비어 있으면 "준비 중"으로 보이고 아무것도 저장하지 않습니다. `endpoint`(신청 양식)와 따로 있어 게시판만 먼저 열 수 있습니다. 글은 승인 없이 바로 공개됩니다. 시트의 "숨김" 칸에 아무 글자나 적으면 홈페이지에서 사라집니다.

## 배포

GitHub Pages가 `main` 브랜치의 맨 위 폴더를 그대로 보여줍니다. `build.bat` 실행 후 바뀐 파일을 모두 올리면 몇 분 안에 반영됩니다.

```
git add -A
git commit -m "내용 수정"
git push
```

### 회원가입과 관리자 페이지

설정 순서는 `member/설정방법.md`에 있습니다. `site.json`의 `member`가 비어 있으면 로그인 메뉴가 보이지 않고, 페이지에는 준비 중으로 표시됩니다.

### 출판 준비 진단과 통합 검색

진단의 질문과 결과 글은 `content/check.json`에서 고칩니다. 통합 검색이 쓰는 `data/search.json`은 빌드할 때 자동으로 만들어집니다.

### 검색 등록

`site.json`의 `searchVerify`에 구글 서치 콘솔(`google`)과 네이버 서치어드바이저(`naver`)의 확인 코드(`content` 값만)를 넣고 `build.bat`을 실행합니다. 등록이 끝난 뒤에도 코드를 지우면 안 됩니다. 두 곳에 제출할 사이트맵 주소는 `https://writerswindow.com/sitemap.xml`입니다. 네이버의 RSS 제출에는 `https://writerswindow.com/rss.xml`을 넣습니다. 날짜가 있는 새 글을 추가하고 빌드하면 RSS에도 자동으로 들어갑니다.

작가 이름으로 검색될 때 쓰는 설명은 `authors.json`의 `seo`, 화면 아래 질문과 답은 `faq`에서 고칩니다. 검색용 데이터는 화면에 보이는 내용과 같아야 합니다. `robots.txt`(검색 로봇 허용), `llms.txt`(AI용 안내문), `sitemap.xml`의 수정일은 빌드할 때 자동으로 만들어집니다. `content/.lastmod.json`은 수정일을 기억하는 파일이니 지우지 않습니다. `indexNowKey`는 네이버와 빙에 바뀐 주소를 알릴 때 쓰는 공개 확인값으로, 비밀번호가 아닙니다.

### 도메인

운영 도메인은 `writerswindow.com`이고 카페24에서 관리합니다. `site.json`의 `domain`을 바꾸고 `build.bat`을 실행하면 `CNAME`, `sitemap.xml`, `robots.txt`, 대표 주소(canonical)가 함께 바뀝니다.

카페24 DNS 설정값:

| 종류 | 호스트 | 값 |
| --- | --- | --- |
| A | (빈칸 또는 @) | 185.199.108.153 (카페24는 루트 도메인에 IP를 하나만 허용함) |
| CNAME | www | dandelionmedia.github.io |

`CNAME` 파일을 지우면 도메인 연결이 끊어지므로 지우지 마세요. 보안 접속은 GitHub 저장소의 Settings → Pages → Enforce HTTPS에서 켭니다.

## 다음 단계로 남긴 기능

원고 파일 접수, 작가 인터뷰와 수강 후기, 도서 직접 판매와 결제, 회원제와 작가 커뮤니티, 온라인 교육 플랫폼.
