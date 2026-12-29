const canvasGame = document.getElementById("game");
const ctxGame = canvasGame.getContext("2d");

const scoreElement = document.getElementById("score");
const livesElement = document.getElementById("lives");
const levelElement = document.getElementById("level");
const statusElement = document.getElementById("status");

// Estado das teclas direcionais
const keyboard = {
    ArrowUp: false,
    ArrowDown: false,
    ArrowLeft: false,
    ArrowRight: false
};

const keyboardSpeed = 420;
// Tecla pressionada
window.addEventListener("keydown", event => {
    if (event.code in keyboard) {
        event.preventDefault();
        keyboard[event.code] = true;
    }
});

// Tecla liberada
window.addEventListener("keyup", event => {
    if (event.code in keyboard) {
        keyboard[event.code] = false;
    }
});

const WIDTH = canvasGame.width;
const HEIGHT = canvasGame.height;

const DEAD_ZONE = 0.15;

// Tipos de balões
const balloonTypes = [
    { color: "#ef4444", points: 10 },
    { color: "#3b82f6", points: 20 },
    { color: "#22c55e", points: 30 },
    { color: "#facc15", points: 50 }
];

// Estado do jogo
const game = {
    running: false,
    over: false,
    score: 0,
    lives: 5,
    level: 1,
    spawnTimer: 0,
    spawnInterval: 1.0,
    lastTime: 0,
    shotCooldown: 0
};

// Mira
const cross = {
    x: WIDTH / 2,
    y: HEIGHT / 2,
    size: 15,
    speed: 420
};

// Objetos do jogo
let balloons = [];
let particles = [];

let gamepadIndex = null;
let previousShoot = false;
let previousStart = false;

// --------------------------------
// GAMEPAD
// --------------------------------

window.addEventListener("gamepadconnected", event => {
    gamepadIndex = event.gamepad.index;
    statusElement.textContent =
        "Controle conectado: " + event.gamepad.id;
});

window.addEventListener("gamepaddisconnected", event => {
    if (gamepadIndex === event.gamepad.index) {
        gamepadIndex = null;
        statusElement.textContent = "Controle desconectado";
        previousShoot = false;
        previousStart = false;
    }
});

// --------------------------------
// ZONA MORTA
// --------------------------------

function applyDeadZone(value) {
    return Math.abs(value) < DEAD_ZONE ? 0 : value;
}

// --------------------------------
// INICIAR JOGO
// --------------------------------

function startGame() {
    game.running = true;
    game.over = false;

    game.score = 0;
    game.lives = 5;
    game.level = 1;

    game.spawnTimer = 0;
    game.spawnInterval = 1.0;
    game.shotCooldown = 0;

    balloons = [];
    particles = [];

    cross.x = WIDTH / 2;
    cross.y = HEIGHT / 2;

    updateHUD();
}

// --------------------------------
// ATUALIZAR HUD
// --------------------------------

function updateHUD() {
    scoreElement.textContent = game.score;
    livesElement.textContent = game.lives;
    levelElement.textContent = game.level;
}

// --------------------------------
// CRIAR BALÕES
// --------------------------------

function createBalloon() {

    // Escolhe uma cor aleatória
    const type = balloonTypes[
        Math.floor(Math.random() * balloonTypes.length)
    ];

    const radius = 22 + Math.random() * 12;

    balloons.push({
        x: radius + Math.random() * (WIDTH - radius * 2),
        y: -radius,
        radius: radius,
        speed: (70 + Math.random() * 80) *
            (1 + (game.level - 1) * 0.15),
        color: type.color,
        points: type.points
    });
}

// --------------------------------
// DESENHAR BALÃO
// --------------------------------

function drawBalloon(balloon) {
    const { x, y, radius, color } = balloon;
    // Corpo
    const gradient = ctxGame.createRadialGradient(
        x - radius * 0.3,
        y - radius * 0.4,
        2,
        x,
        y,
        radius
    );

    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(0.2, color);
    gradient.addColorStop(1, "#111827");

    ctxGame.fillStyle = gradient;

    ctxGame.beginPath();

    ctxGame.ellipse(
        x,
        y,
        radius * 0.8,
        radius,
        0,
        0,
        Math.PI * 2
    );

    ctxGame.fill();

    // Nó do balão
    ctxGame.fillStyle = color;

    ctxGame.beginPath();
    ctxGame.moveTo(x - 5, y + radius - 2);
    ctxGame.lineTo(x + 5, y + radius - 2);
    ctxGame.lineTo(x, y + radius + 9);
    ctxGame.closePath();
    ctxGame.fill();

    // Barbante
    ctxGame.strokeStyle = "#aaaaaa";
    ctxGame.lineWidth = 1;

    ctxGame.beginPath();

    ctxGame.moveTo(x, y + radius + 9);

    ctxGame.quadraticCurveTo(
        x - 10,
        y + radius + 25,
        x,
        y + radius + 40
    );

    ctxGame.stroke();
}

// --------------------------------
// DESENHAR MIRA
// --------------------------------

function drawCross() {
    const s = cross.size;
    ctxGame.save();
    ctxGame.strokeStyle = "#00ff80";
    ctxGame.lineWidth = 2;

    ctxGame.shadowColor = "#00ff80";
    ctxGame.shadowBlur = 10;
    ctxGame.beginPath();

    // Horizontal
    ctxGame.moveTo(cross.x - s, cross.y);
    ctxGame.lineTo(cross.x + s, cross.y);

    // Vertical
    ctxGame.moveTo(cross.x, cross.y - s);
    ctxGame.lineTo(cross.x, cross.y + s);

    // Círculo
    ctxGame.moveTo(cross.x + 10, cross.y);

    ctxGame.arc(
        cross.x,
        cross.y,
        10,
        0,
        Math.PI * 2
    );

    ctxGame.stroke();

    ctxGame.restore();
}

// --------------------------------
// ATIRAR
// --------------------------------
function shoot() {
    if (!game.running) return;

    if (game.shotCooldown > 0) return;

    game.shotCooldown = 0.20;

    // Procura balão atingido pela mira
    for (let i = balloons.length - 1; i >= 0; i--) {

        const balloon = balloons[i];

        const dx = cross.x - balloon.x;
        const dy = cross.y - balloon.y;

        const distance = Math.sqrt(dx * dx + dy * dy);

        // Verifica colisão
        if (distance <= balloon.radius + 10) {

            // Acrescenta pontos
            game.score += balloon.points;

            // Cria explosão
            createParticles(balloon);

            // Remove balão
            balloons.splice(i, 1);

            updateHUD();

            // Atualiza nível
            const newLevel =
                Math.floor(game.score / 100) + 1;

            if (newLevel > game.level) {

                game.level = newLevel;

                game.spawnInterval = Math.max(
                    0.3,
                    1.0 - (game.level - 1) * 0.08
                );

                updateHUD();
            }

            break;
        }
    }
}

// --------------------------------
// PARTÍCULAS
// --------------------------------

function createParticles(balloon) {

    for (let i = 0; i < 12; i++) {

        const angle = Math.random() * Math.PI * 2;

        const speed = 60 + Math.random() * 150;

        particles.push({

            x: balloon.x,
            y: balloon.y,

            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,

            life: 0.5,

            color: balloon.color
        });
    }
}

function updateParticles(dt) {

    particles.forEach(p => {

        p.x += p.vx * dt;
        p.y += p.vy * dt;

        p.life -= dt;
    });

    particles = particles.filter(p => p.life > 0);

    particles.forEach(p => {

        ctxGame.globalAlpha = p.life * 2;

        ctxGame.fillStyle = p.color;

        ctxGame.beginPath();

        ctxGame.arc(p.x, p.y, 4, 0, Math.PI * 2);

        ctxGame.fill();
    });

    ctxGame.globalAlpha = 1;
}

// --------------------------------
// ATUALIZAR BALÕES
// --------------------------------

function updateBalloons(dt) {

    for (let i = balloons.length - 1; i >= 0; i--) {

        const balloon = balloons[i];

        balloon.y += balloon.speed * dt;

        // Balão chegou ao fundo
        if (balloon.y - balloon.radius > HEIGHT) {

            balloons.splice(i, 1);

            game.lives--;

            updateHUD();

            if (game.lives <= 0) {
                gameOver();
            }
        }
    }
}

// --------------------------------
// GAME OVER
// --------------------------------

function gameOver() {

    game.running = false;
    game.over = true;

    statusElement.textContent =
        "Fim de jogo! Pressione Start para reiniciar.";
}

function handleKeyboard(dt) {

    let dx = 0;
    let dy = 0;

    if (keyboard.ArrowLeft) dx -= 1;
    if (keyboard.ArrowRight) dx += 1;

    if (keyboard.ArrowUp) dy -= 1;
    if (keyboard.ArrowDown) dy += 1;

    // Normaliza movimento diagonal
    const length = Math.sqrt(dx * dx + dy * dy);

    if (length > 0) {
        dx /= length;
        dy /= length;
    }

    cross.x += dx * keyboardSpeed * dt;
    cross.y += dy * keyboardSpeed * dt;

    // Limites do canvas
    cross.x = Math.max(
        cross.size,
        Math.min(WIDTH - cross.size, cross.x)
    );

    cross.y = Math.max(
        cross.size,
        Math.min(HEIGHT - cross.size, cross.y)
    );
}
// --------------------------------
// CONTROLE DO GAMEPAD
// --------------------------------

function handleGamepad(dt) {

    const gamepads = navigator.getGamepads();

    // Procura controle conectado
    if (gamepadIndex === null) {

        for (const gp of gamepads) {

            if (gp) {
                gamepadIndex = gp.index;
                break;
            }
        }
    }

    if (gamepadIndex === null) return;

    const gp = gamepads[gamepadIndex];

    if (!gp) return;

    // Eixos 2 e 3
    const axisX = applyDeadZone(gp.axes[0] ?? 0);
    const axisY = applyDeadZone(gp.axes[1] ?? 0);

    // Movimentação da mira
    cross.x += axisX * cross.speed * dt;
    cross.y += axisY * cross.speed * dt;

    // Limites do canvas
    cross.x = Math.max(
        cross.size,
        Math.min(WIDTH - cross.size, cross.x)
    );

    cross.y = Math.max(
        cross.size,
        Math.min(HEIGHT - cross.size, cross.y)
    );

    // Botão A - índice 0
    const shootPressed = gp.buttons[0]?.pressed ?? false;

    // Detecta transição de solto para pressionado
    if (shootPressed && !previousShoot) {
        shoot();
    }

    previousShoot = shootPressed;

    // Botão Start - índice 9
    const startPressed = gp.buttons[11]?.pressed ?? false;

    if (startPressed && !previousStart) {

        if (!game.running) {
            startGame();
            statusElement.textContent = "Jogo em andamento!";
        }
    }

    previousStart = startPressed;
}

// --------------------------------
// TECLADO ALTERNATIVO
// --------------------------------

window.addEventListener("keydown", event => {

    if (event.code === "Space" && !event.repeat) {
        shoot();
    }

    if ((event.code === "Enter" || event.code === "NumpadEnter") && !game.running) {
        startGame();
        statusElement.textContent = "Jogo em andamento!";
    }
});

// --------------------------------
// ATUALIZAÇÃO DO JOGO
// --------------------------------

function update(timestamp) {

    const dt = game.lastTime
        ? Math.min((timestamp - game.lastTime) / 1000, 0.05)
        : 0;

    game.lastTime = timestamp;

    // Fundo
    ctxGame.clearRect(0, 0, WIDTH, HEIGHT);

    // Atualiza controle
    handleGamepad(dt);
    handleKeyboard(dt);

    if (game.running) {

        // Tempo entre disparos
        game.shotCooldown = Math.max(
            0,
            game.shotCooldown - dt
        );

        // Geração dos balões
        game.spawnTimer += dt;

        if (game.spawnTimer >= game.spawnInterval) {

            game.spawnTimer = 0;

            createBalloon();
        }

        // Atualização dos objetos
        updateBalloons(dt);
        updateParticles(dt);
    } else {
        updateParticles(dt);
    }

    // Desenhar balões
    balloons.forEach(drawBalloon);

    // Desenhar mira
    drawCross();

    // Tela inicial
    if (!game.running) {

        ctxGame.fillStyle = "rgba(0,0,0,0.65)";

        ctxGame.fillRect(0, 0, WIDTH, HEIGHT);

        ctxGame.textAlign = "center";

        ctxGame.fillStyle = "#4ade80";

        ctxGame.font = "bold 42px Arial";

        ctxGame.fillText(
            game.over ? "GAME OVER" : "BALLOON SHOOTER",
            WIDTH / 2,
            HEIGHT / 2 - 35
        );

        ctxGame.fillStyle = "#ffffff";

        ctxGame.font = "20px Arial";

        ctxGame.fillText(
            game.over
                ? `Pontuação final: ${game.score}`
                : "Pressione START ou ENTER para começar",
            WIDTH / 2,
            HEIGHT / 2 + 20
        );
    }

    requestAnimationFrame(update);
}

// Inicialização
drawCross = drawCross;

requestAnimationFrame(update);