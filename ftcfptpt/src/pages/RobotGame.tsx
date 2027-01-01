import { siteUrl } from "../site";
import "./RobotGame.css";

export default function RobotGame() {
  const game = siteUrl("/robot-game/index.html?v=49d8626");
  return (
    <div className="robot-game">
      <nav aria-label="Điều hướng trò chơi">
        <a href={siteUrl("/#home")}>← Trang chủ</a>
        <a href="https://minhhuynguyenphan6-lang.github.io/dftghjk/" target="_blank" rel="noopener noreferrer">Ranking &amp; Elo ↗</a>
        <a href={game} target="_blank" rel="noopener noreferrer">Mở tab mới ↗</a>
      </nav>
      <iframe title="Mô phỏng tập lái robot 23321 FPT Đà Nẵng"
        src={game} allow="fullscreen; gamepad; autoplay" allowFullScreen />
    </div>
  );
}
