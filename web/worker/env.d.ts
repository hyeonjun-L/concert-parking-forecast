// wrangler types가 만든 전역 Env에 secret을 더해요(값은 secret·.dev.vars에만 있어요).
interface Env {
  KEY_REALTIME?: string;
}
