import './styles.css';
import { AppController } from './app/AppController';

const app = new AppController();
void app.initialize().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  const target = document.getElementById('permission-message');
  if (target) target.textContent = `应用初始化失败：${message}`;
});
