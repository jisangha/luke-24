// 누가복음 24일 설정
// 여기 값은 모두 웹페이지에 공개돼도 되는 값이에요. 비밀 키(service_role, secret, VAPID 비밀 키)는 절대 넣지 마세요.
// supabaseUrl 과 supabaseAnonKey 가 비어 있으면 기록이 각자 기기에만 남는 모드로 동작해요.
window.LUKE24_CONFIG = {
  // Supabase → Project Settings → API (또는 Data API) 의 Project URL. 예: https://abcd1234.supabase.co
  supabaseUrl: 'https://gnbeskhadfogtjxiksct.supabase.co',
  // 같은 곳의 anon public 키, 또는 API Keys 의 sb_publishable_ 로 시작하는 키
  supabaseAnonKey: 'sb_publishable_Y2hiJitWcMiy8xe5tymsCg_j_L72j0x',
  // 웹 푸시 공개 키 (node scripts/vapid-keys.js 가 채워 줘요)
  vapidPublicKey: 'BO3b0O-65YGiyrYRxNNFSjnmB-YgU9Wxk-eWq0kWLcsedg62PhUSlP_40P-B4kzTDPx4kr7GTOYnWJoAScDUtT8',
};
