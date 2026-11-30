import './globals.css';

export const metadata = {
  title: '경우의수 폼',
  description: '말로 설명하면 경우의 수대로 움직이는 폼을 만들어 주는 관리자 사이트',
};

export default function RootLayout({ children }) {
  return (
    <html lang="ko">
      <head>
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.css" />
      </head>
      <body>{children}</body>
    </html>
  );
}
