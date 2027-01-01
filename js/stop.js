// 새 소식 메일 수신 거부: 메일 검사 프로그램이 주소를 미리 열어 보는 일이 있어, 사람이 단추를 눌러야 처리함
(() => {
  const box = document.querySelector('[data-stop]'), b = box.querySelector('button'), m = box.querySelector('[role=status]'), key = new URLSearchParams(location.search).get('k') || '';
  if (!/^[0-9a-f-]{36}$/.test(key)) { b.hidden = true; m.textContent = key === 'test' ? '시험으로 보낸 메일입니다. 회원이 받는 메일에서는 여기에서 바로 수신을 거부할 수 있습니다.' : '주소가 맞지 않습니다. 메일의 수신 거부 링크를 다시 눌러 주세요.'; return; }
  b.addEventListener('click', async () => {
    b.disabled = true; try { const r = await fetch(`${box.dataset.url}/rest/v1/rpc/news_stop`, { method: 'POST', headers: { apikey: box.dataset.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_key: key }) }); if (!r.ok) throw 0; b.hidden = true; m.textContent = `${new Date().toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'long' })}에 수신 거부를 처리했습니다. 앞으로 작가의 창 새 소식 메일을 보내지 않습니다.`; } catch { b.disabled = false; m.textContent = '처리하지 못했습니다. 잠시 뒤 다시 눌러 주세요.'; }
  });
})();
