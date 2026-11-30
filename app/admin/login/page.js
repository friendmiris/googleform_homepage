import { redirect } from 'next/navigation';

// 로그인 기능을 없앴어요. 예전 주소로 들어오면 관리자 화면으로 보냅니다.
export default function Login() {
  redirect('/admin');
}
