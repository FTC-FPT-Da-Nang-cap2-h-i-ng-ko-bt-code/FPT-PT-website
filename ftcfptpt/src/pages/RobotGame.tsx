import { useState } from "react";
import { siteUrl } from "../site";
import "./RobotGame.css";

// Ranking and Elo are configured for the upstream GitHub Pages origin.
const upstream = "https://minhhuynguyenphan6-lang.github.io/dftghjk/";

export default function RobotGame() {
  const [practice, setPractice] = useState(false);
  return (
    <div className="robot-game">
      <nav aria-label="Điều hướng trò chơi">
        <a href={siteUrl("/#home")}>← Trang chủ</a>
        <button type="button" onClick={() => setPractice(!practice)}>
          {practice ? "Về bản online" : "Bản dự phòng"}
        </button>
        <a href={upstream} target="_blank" rel="noopener noreferrer">Mở tab mới ↗</a>
      </nav>
      {practice && <div role="status">Bản tập lái dự phòng. Mở bản online để chơi Ranking và Elo.</div>}
      <iframe
        title="Mô phỏng tập lái robot 23321 FPT Đà Nẵng"
        src={practice ? siteUrl("/robot-game/index.html") : upstream}
        allow="fullscreen; gamepad; autoplay"
        allowFullScreen
      />
    </div>
  );
}
