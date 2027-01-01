// 네이버 회원 정보를 Supabase 가 읽는 모양으로 바꿔 주는 함수 (Edge Function 이름: naver-userinfo, Verify JWT 끔)
// 네이버 이메일은 일부러 넘기지 않습니다. 남의 이메일을 내세워 다른 회원의 계정에 연결되는 일을 막기 위함입니다.
Deno.serve(async (req: Request) => {
  const authorization = req.headers.get('Authorization') ?? '';
  if (!/^Bearer \S+$/i.test(authorization)) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const r = await fetch('https://openapi.naver.com/v1/nid/me', { headers: { Authorization: authorization } });
  if (!r.ok) return Response.json({ error: 'naver' }, { status: r.status });
  const me = (await r.json())?.response;
  if (!me?.id) return Response.json({ error: 'naver' }, { status: 502 });
  const name = me.name ?? me.nickname ?? '';
  return Response.json({ sub: me.id, name, full_name: name });
});
