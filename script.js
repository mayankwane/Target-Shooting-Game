
import * as THREE from 'three';

// ==========================================
// 1. GAME INITIALIZATION
// ==========================================

const container = document.getElementById("gameCanvas");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x91c9e9);
scene.fog = new THREE.Fog(0x91c9e9, 45, 115);

const camera = new THREE.PerspectiveCamera(
    70,
    window.innerWidth / window.innerHeight,
    0.1,
    250
);

camera.position.set(0, 1.7, 8);

const renderer = new THREE.WebGLRenderer({
    antialias: true
});

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

container.appendChild(renderer.domElement);

// ==========================================
// 2. LIGHTING
// ==========================================

scene.add(new THREE.HemisphereLight(
    0xc9e8ff,
    0x55442a,
    2
));

const sun = new THREE.DirectionalLight(0xffe5b0, 3);

sun.position.set(-15, 25, 15);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);

sun.shadow.camera.left = -65;
sun.shadow.camera.right = 65;
sun.shadow.camera.top = 65;
sun.shadow.camera.bottom = -65;

scene.add(sun);

// ==========================================
// 3. GAME VARIABLES
// ==========================================

let score = 0;
let level = 1;
let timeLeft = 90;

let ammo = 10;
const maxAmmo = 10;

let playerHealth = 100;
const maxHealth = 100;

let shots = 0;
let hits = 0;

let running = false;
let paused = false;
let scoped = false;
let isReloading = false;

let yaw = 0;
let pitch = 0;

let lastShot = 0;
let flashEnd = 0;

let timerInterval;
let toastTimeout;
let damageTimeout;

const keys = {};

const clock = new THREE.Clock();
const raycaster = new THREE.Raycaster();

const center = new THREE.Vector2(0, 0);

let targets = [];
let enemies = [];
let enemyProjectiles = [];

let scenery = new THREE.Group();
scene.add(scenery);

// HTML elements
const messageScreen = document.getElementById("messageScreen");
const startButton = document.getElementById("startButton");
const messageText = document.getElementById("messageText");

const mapCanvas = document.getElementById("minimap");
const mapCtx = mapCanvas.getContext("2d");

// ==========================================
// 4. MATERIALS
// ==========================================

const materials = {

    wood: new THREE.MeshStandardMaterial({
        color: 0x79502c,
        roughness: 0.9
    }),

    darkWood: new THREE.MeshStandardMaterial({
        color: 0x38251a
    }),

    black: new THREE.MeshStandardMaterial({
        color: 0x171a1c,
        metalness: 0.6,
        roughness: 0.4
    }),

    red: new THREE.MeshStandardMaterial({
        color: 0xd92725
    }),

    white: new THREE.MeshStandardMaterial({
        color: 0xf3eee3
    }),

    yellow: new THREE.MeshStandardMaterial({
        color: 0xffd43b
    }),

    blue: new THREE.MeshStandardMaterial({
        color: 0x2175c5
    })
};

// ==========================================
// 5. HELPER FUNCTIONS
// ==========================================

function box(parent, x, y, z, sx, sy, sz, material) {

    const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(sx, sy, sz),
        material
    );

    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    parent.add(mesh);

    return mesh;
}

function cylinder(parent, x, y, z, radius, height, material) {

    const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, height, 16),
        material
    );

    mesh.position.set(x, y, z);
    mesh.castShadow = true;

    parent.add(mesh);

    return mesh;
}

function showToast(text) {

    const toast = document.getElementById("toast");

    toast.textContent = text;
    toast.style.opacity = "1";

    clearTimeout(toastTimeout);

    toastTimeout = setTimeout(() => {
        toast.style.opacity = "0";
    }, 900);
}

// ==========================================
// 6. ENVIRONMENT CLEANUP
// ==========================================

function clearScenery() {

    scene.remove(scenery);

    scenery.traverse(object => {

        if (object.geometry) {
            object.geometry.dispose();
        }
    });

    scenery = new THREE.Group();
    scene.add(scenery);

    targets = [];
    enemies = [];
    enemyProjectiles = [];
}

// ==========================================
// 7. LARGE GROUND
// ==========================================

function createGround(desert) {

    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(220, 220),
        new THREE.MeshStandardMaterial({
            color: desert ? 0xc5a16e : 0x3d7930,
            roughness: 1
        })
    );

    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;

    scenery.add(ground);

    // Grass and terrain details

    for (let i = 0; i < 300; i++) {

        const x = (Math.random() - 0.5) * 110;
        const z = (Math.random() - 0.5) * 110;

        if (desert) {

            const rock = new THREE.Mesh(
                new THREE.DodecahedronGeometry(
                    0.3 + Math.random() * 1.3
                ),
                new THREE.MeshStandardMaterial({
                    color: 0x947456,
                    roughness: 1
                })
            );

            rock.position.set(x, 0.35, z);
            rock.scale.y = 0.6 + Math.random();
            scenery.add(rock);

        } else {

            const grass = new THREE.Mesh(
                new THREE.ConeGeometry(0.1, 0.65, 4),
                new THREE.MeshStandardMaterial({
                    color: Math.random() > 0.5
                        ? 0x477e2d
                        : 0x91a83b
                })
            );

            grass.position.set(x, 0.3, z);
            scenery.add(grass);
        }
    }
}

// ==========================================
// 8. TREES AND MOUNTAINS
// ==========================================

function createEnvironmentDetails(desert) {

    for (let i = 0; i < 35; i++) {

        const x = (Math.random() - 0.5) * 100;
        const z = (Math.random() - 0.5) * 100;

        // Keep player starting area clear
        if (Math.abs(x) < 8 && z > -8 && z < 12) {
            continue;
        }

        if (!desert) {

            cylinder(
                scenery,
                x, 2, z,
                0.3, 4,
                materials.wood
            );

            const leaves = new THREE.Mesh(
                new THREE.ConeGeometry(2, 5, 8),
                new THREE.MeshStandardMaterial({
                    color: 0x285d25
                })
            );

            leaves.position.set(x, 5, z);
            leaves.castShadow = true;

            scenery.add(leaves);

        } else {

            const mountain = new THREE.Mesh(
                new THREE.DodecahedronGeometry(
                    5 + Math.random() * 7,
                    1
                ),
                new THREE.MeshStandardMaterial({
                    color: 0x84634b,
                    roughness: 1
                })
            );

            mountain.position.set(x, 3, z);
            mountain.scale.y = 1.5;

            scenery.add(mountain);
        }
    }
}

// ==========================================
// 9. SHOOTING TARGETS
// ==========================================

function createTarget(x, y, z) {

    const target = new THREE.Group();

    target.position.set(x, y, z);

    const backing = new THREE.Mesh(
        new THREE.CylinderGeometry(1.05, 1.05, 0.12, 48),
        materials.darkWood
    );

    backing.rotation.x = Math.PI / 2;
    target.add(backing);

    const rings = [
        [0.98, materials.white, 10],
        [0.79, materials.black, 20],
        [0.62, materials.white, 30],
        [0.47, materials.red, 50],
        [0.31, materials.white, 75],
        [0.17, materials.yellow, 100]
    ];

    const hitParts = [];

    rings.forEach((ring, index) => {

        const disc = new THREE.Mesh(
            new THREE.CircleGeometry(ring[0], 48),
            ring[1]
        );

        disc.position.z = 0.075 + index * 0.003;

        disc.userData.points = ring[2];
        disc.userData.targetRoot = target;

        target.add(disc);
        hitParts.push(disc);
    });

    // Wooden stand

    box(target, -0.45, -1.55, -0.02,
        0.13, 1.35, 0.14, materials.wood);

    box(target, 0.45, -1.55, -0.02,
        0.13, 1.35, 0.14, materials.wood);

    box(target, 0, -1.05, -0.02,
        1.2, 0.12, 0.15, materials.darkWood);

    target.userData.hitParts = hitParts;

    scenery.add(target);
    targets.push(target);

    return target;
}

// ==========================================
// 10. ENEMY SOLDIER MODELS
// ==========================================

function createEnemy(x, z) {

    const enemy = new THREE.Group();

    const uniform = new THREE.MeshStandardMaterial({
        color: 0x46543a,
        roughness: 0.9
    });

    const dark = new THREE.MeshStandardMaterial({
        color: 0x202923
    });

    const skin = new THREE.MeshStandardMaterial({
        color: 0xb58c6b
    });

    // Body

    const body = box(
        enemy, 0, 1.05, 0,
        0.65, 0.9, 0.35,
        uniform
    );

    // Head

    const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 16, 16),
        skin
    );

    head.position.y = 1.7;
    enemy.add(head);

    // Helmet

    const helmet = new THREE.Mesh(
        new THREE.SphereGeometry(
            0.25, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2
        ),
        dark
    );

    helmet.position.y = 1.85;
    enemy.add(helmet);

    // Legs

    box(enemy, -0.18, 0.35, 0,
        0.2, 0.7, 0.25, dark);

    box(enemy, 0.18, 0.35, 0,
        0.2, 0.7, 0.25, dark);

    // Arms

    box(enemy, -0.42, 1.1, 0,
        0.18, 0.65, 0.2, uniform);

    box(enemy, 0.42, 1.1, 0,
        0.18, 0.65, 0.2, uniform);

    // Weapon

    box(enemy, 0.22, 1.0, 0.48,
        0.12, 0.12, 0.85, materials.black);

    enemy.position.set(x, 0, z);

    enemy.userData.health = 2;
    enemy.userData.phase = Math.random() * 10;
    enemy.userData.nextShot =
        performance.now() + 2000 + Math.random() * 2000;

    enemy.userData.hitParts = [body, head];

    body.userData.enemyRoot = enemy;
    head.userData.enemyRoot = enemy;

    enemy.traverse(object => {

        if (object.isMesh) {
            object.castShadow = true;
            object.receiveShadow = true;
        }
    });

    scenery.add(enemy);
    enemies.push(enemy);

    return enemy;
}

// ==========================================
// 11. BUILD ENVIRONMENT AND LEVEL
// ==========================================

function buildTargets() {

    const positions = [
        [-8, 2.1, -25],
        [-4, 2.5, -32],
        [0, 2.2, -24],
        [4, 2.5, -30],
        [8, 2.0, -25],
        [0, 3.7, -40]
    ];

    positions.forEach(position => {

        createTarget(
            position[0],
            position[1],
            position[2]
        );
    });
}

function buildEnemies() {

    const count = Math.min(3 + level * 2, 12);

    for (let i = 0; i < count; i++) {

        createEnemy(
            (Math.random() - 0.5) * 65,
            -18 - Math.random() * 48
        );
    }
}

function buildEnvironment() {

    const desert = level % 2 === 0;

    clearScenery();

    scene.background = new THREE.Color(
        desert ? 0x87c5ed : 0x91c9e9
    );

    scene.fog.color.set(
        desert ? 0xd4b68b : 0x91c9e9
    );

    createGround(desert);
    createEnvironmentDetails(desert);
    buildTargets();
    buildEnemies();

    document.getElementById("environmentName").textContent =
        desert ? "DESERT RANGE" : "GREEN RANGE";

    showToast(
        desert ? "DESERT TRAINING RANGE" : "GREEN TRAINING RANGE"
    );
}

// ==========================================
// 12. 3D FIRST PERSON RIFLE
// ==========================================

const gun = new THREE.Group();
camera.add(gun);
scene.add(camera);

const gunMetal = new THREE.MeshStandardMaterial({
    color: 0x25282a,
    metalness: 0.85,
    roughness: 0.3
});

const gunBody = new THREE.MeshStandardMaterial({
    color: 0x822d24,
    metalness: 0.5,
    roughness: 0.4
});

const gunBlack = new THREE.MeshStandardMaterial({
    color: 0x111315,
    metalness: 0.6,
    roughness: 0.35
});

function gunPart(x, y, z, sx, sy, sz, material) {

    const part = new THREE.Mesh(
        new THREE.BoxGeometry(sx, sy, sz),
        material
    );

    part.position.set(x, y, z);
    gun.add(part);

    return part;
}

// Rifle body

gunPart(0, 0, 0, 0.22, 0.24, 0.75, gunBody);

// Receiver

gunPart(0, 0.04, -0.12, 0.25, 0.22, 0.4, gunMetal);

// Barrel

const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.055, 1.15, 16),
    gunMetal
);

barrel.rotation.x = Math.PI / 2;
barrel.position.set(0, 0.08, -0.72);
gun.add(barrel);

// Scope

const scope = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 0.55, 24),
    gunBlack
);

scope.rotation.x = Math.PI / 2;
scope.position.set(0, 0.25, -0.2);
gun.add(scope);

// Scope glass

const glass = new THREE.Mesh(
    new THREE.CircleGeometry(0.08, 24),
    new THREE.MeshBasicMaterial({
        color: 0x40caff,
        transparent: true,
        opacity: 0.7
    })
);

glass.position.set(0, 0.25, -0.48);
gun.add(glass);

// Grip and stock

gunPart(0, -0.03, 0.4,
    0.22, 0.18, 0.5, gunBlack);

gunPart(0, -0.08, -0.58,
    0.24, 0.16, 0.35, gunBody);

gunPart(0, -0.24, 0.1,
    0.14, 0.32, 0.18, gunBlack);

gunPart(0, -0.28, -0.05,
    0.15, 0.32, 0.18, gunBlack);

gun.position.set(0.38, -0.34, -0.75);

// ==========================================
// 13. MUZZLE FLASH
// ==========================================

const flash = new THREE.Group();

const flashLight = new THREE.PointLight(
    0xff9c35, 0, 5
);

flash.add(flashLight);

const flashMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.12, 0.65, 8),
    new THREE.MeshBasicMaterial({
        color: 0xffc044
    })
);

flashMesh.rotation.x = -Math.PI / 2;
flashMesh.position.z = -0.4;

flash.add(flashMesh);

flash.position.set(0, 0.08, -1.3);
flash.visible = false;

gun.add(flash);

// ==========================================
// 14. SOUND EFFECTS
// ==========================================

let audio;

function playTone(freq, duration, type = "sine", volume = 0.1) {

    try {

        if (!audio) {
            audio = new (
                window.AudioContext ||
                window.webkitAudioContext
            )();
        }

        if (audio.state === "suspended") {
            audio.resume();
        }

        const oscillator = audio.createOscillator();
        const gain = audio.createGain();

        oscillator.type = type;
        oscillator.frequency.value = freq;

        gain.gain.setValueAtTime(
            volume,
            audio.currentTime
        );

        gain.gain.exponentialRampToValueAtTime(
            0.001,
            audio.currentTime + duration
        );

        oscillator.connect(gain);
        gain.connect(audio.destination);

        oscillator.start();
        oscillator.stop(audio.currentTime + duration);

    } catch (error) {
        console.log("Audio unavailable");
    }
}

function shootSound() {

    playTone(110, 0.12, "sawtooth", 0.2);
    playTone(55, 0.18, "triangle", 0.15);
}

function hitSound() {

    playTone(850, 0.12);
    playTone(1200, 0.08);
}

// ==========================================
// 15. PLAYER HEALTH SYSTEM
// ==========================================

function updateHealth() {

    document.getElementById("healthValue").textContent =
        playerHealth + " / 100";

    const fill = document.getElementById("healthFill");

    fill.style.width = playerHealth + "%";

    fill.style.background = playerHealth <= 30
        ? "#ff1717"
        : "linear-gradient(90deg,#ff2525,#ff7979)";
}

function takeDamage(amount) {

    if (!running || paused) return;

    playerHealth = Math.max(0, playerHealth - amount);

    updateHealth();

    const overlay = document.getElementById("damageOverlay");

    overlay.style.opacity = "1";

    clearTimeout(damageTimeout);

    damageTimeout = setTimeout(() => {
        overlay.style.opacity = "0";
    }, 250);

    playTone(90, 0.18, "sawtooth", 0.15);

    showToast("UNDER ATTACK! -" + amount + " HP");

    if (playerHealth <= 0) {
        endGame();
    }
}

// ==========================================
// 16. ENEMY AI MOVEMENT
// ==========================================

function updateEnemies(delta) {

    if (!running || paused) return;

    const now = performance.now();

    enemies.forEach(enemy => {

        const phase = enemy.userData.phase;

        // Patrol movement

        enemy.position.x +=
            Math.sin(now * 0.0006 + phase) * delta * 1.7;

        enemy.position.z +=
            Math.cos(now * 0.0004 + phase) * delta * 0.7;

        enemy.position.x = THREE.MathUtils.clamp(
            enemy.position.x, -42, 42
        );

        enemy.position.z = THREE.MathUtils.clamp(
            enemy.position.z, -60, -8
        );

        // Face player

        enemy.lookAt(
            camera.position.x,
            0,
            camera.position.z
        );

        // Enemy attack

        if (now >= enemy.userData.nextShot) {

            enemyShoot(enemy);

            enemy.userData.nextShot =
                now + 1800 + Math.random() * 2200;
        }
    });
}

// ==========================================
// 17. ENEMY PROJECTILES
// ==========================================

function enemyShoot(enemy) {

    const start = enemy.position.clone();
    start.y += 1.3;

    const direction = camera.position.clone()
        .sub(start)
        .normalize();

    const projectile = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 8, 8),
        new THREE.MeshBasicMaterial({
            color: 0xff9a33
        })
    );

    projectile.position.copy(start);
    scenery.add(projectile);

    enemyProjectiles.push({
        mesh: projectile,
        velocity: direction.multiplyScalar(22),
        life: 3
    });

    playTone(130, 0.08, "sawtooth", 0.04);
}

function updateEnemyProjectiles(delta) {

    if (!running || paused) return;

    for (let i = enemyProjectiles.length - 1; i >= 0; i--) {

        const bullet = enemyProjectiles[i];

        bullet.mesh.position.addScaledVector(
            bullet.velocity, delta
        );

        bullet.life -= delta;

        const distance = bullet.mesh.position.distanceTo(
            camera.position
        );

        if (distance < 1.1) {

            takeDamage(8);

            scenery.remove(bullet.mesh);
            enemyProjectiles.splice(i, 1);

            continue;
        }

        if (bullet.life <= 0) {

            scenery.remove(bullet.mesh);
            enemyProjectiles.splice(i, 1);
        }
    }
}

// ==========================================
// 18. SHOOTING SYSTEM
// ==========================================

function shoot() {

    if (!running || paused || ammo <= 0 || isReloading) {
        return;
    }

    const now = performance.now();

    if (now - lastShot < 250) return;

    lastShot = now;

    ammo--;
    shots++;

    shootSound();

    // Rifle recoil

    gun.position.z = -0.62;

    flash.visible = true;
    flashLight.intensity = 8;

    flashEnd = now + 75;

    // Aim ray from screen center

    raycaster.setFromCamera(center, camera);

    const allParts = [];

    targets.forEach(target => {
        allParts.push(...target.userData.hitParts);
    });

    enemies.forEach(enemy => {
        allParts.push(...enemy.userData.hitParts);
    });

    const intersections = raycaster.intersectObjects(
        allParts,
        false
    );

    if (intersections.length > 0) {

        const hitPart = intersections[0].object;

        // ENEMY HIT

        const enemy = hitPart.userData.enemyRoot;

        if (enemy && enemies.includes(enemy)) {

            enemy.userData.health--;

            if (enemy.userData.health <= 0) {

                hits++;
                score += 150;

                scenery.remove(enemy);

                enemies = enemies.filter(
                    item => item !== enemy
                );

                showToast("ENEMY ELIMINATED +150");

                hitSound();

                // Replace eliminated enemy

                setTimeout(() => {

                    if (!running) return;

                    createEnemy(
                        (Math.random() - 0.5) * 75,
                        -15 - Math.random() * 50
                    );

                }, 2500);

                // Level progression

                if (hits % 5 === 0) {
                    nextLevel();
                }

            } else {

                showToast("ENEMY HIT!");
                hitSound();
            }

            showHitMarker();

        } else {

            // BULLSEYE HIT

            const target = hitPart.userData.targetRoot;

            if (target && targets.includes(target)) {

                hits++;

                const points = hitPart.userData.points;
                const bonus = level * 10;

                score += points + bonus;

                hitSound();
                showHitMarker();

                scenery.remove(target);

                targets = targets.filter(
                    item => item !== target
                );

                showToast("+" + (points + bonus) + " POINTS!");

                // Spawn new target

                setTimeout(() => {

                    if (!running) return;

                    createTarget(
                        (Math.random() - 0.5) * 14,
                        2 + Math.random() * 1.5,
                        -17 - Math.random() * 20
                    );

                }, 800);

                if (hits % 5 === 0) {
                    nextLevel();
                }
            }
        }

    } else {

        showToast("MISSED!");
    }

    updateHUD();
}

// ==========================================
// 19. HIT MARKER
// ==========================================

function showHitMarker() {

    const marker = document.getElementById("hitMarker");

    marker.style.opacity = "1";

    setTimeout(() => {
        marker.style.opacity = "0";
    }, 180);
}

// ==========================================
// 20. RELOAD SYSTEM
// ==========================================

function reload() {

    if (!running || paused || isReloading || ammo === maxAmmo) {
        return;
    }

    isReloading = true;

    showToast("RELOADING...");

    playTone(300, 0.15, "square", 0.08);

    setTimeout(() => {

        if (running) {

            ammo = maxAmmo;
            updateHUD();
        }

        isReloading = false;

    }, 1200);
}

// ==========================================
// 21. LEVEL PROGRESSION
// ==========================================

function nextLevel() {

    level++;

    showToast("LEVEL " + level + " UNLOCKED!");

    playTone(500, 0.3);
    playTone(800, 0.4);

    buildEnvironment();

    updateHUD();
}

// ==========================================
// 22. HUD UPDATES
// ==========================================

function updateHUD() {

    document.getElementById("score").textContent =
        String(score).padStart(4, "0");

    document.getElementById("level").textContent =
        String(level).padStart(2, "0");

    document.getElementById("ammo").textContent =
        ammo + " / " + maxAmmo;

    const accuracy = shots > 0
        ? Math.round((hits / shots) * 100)
        : 0;

    document.getElementById("accuracy").textContent =
        accuracy + "%";

    document.getElementById("timer").textContent =
        timeLeft;

    updateHealth();
}

// ==========================================
// 23. TACTICAL MINIMAP
// ==========================================

function drawMinimap() {

    const ctx = mapCtx;

    const w = mapCanvas.width;
    const h = mapCanvas.height;

    ctx.clearRect(0, 0, w, h);

    // Map background

    ctx.fillStyle = level % 2 === 0
        ? "#80664b"
        : "#263e32";

    ctx.fillRect(0, 0, w, h);

    // Grid

    ctx.strokeStyle = "#ffffff25";
    ctx.lineWidth = 1;

    for (let i = 0; i <= 200; i += 25) {

        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 200);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(200, i);
        ctx.stroke();
    }

    // Convert world coordinates to map coordinates

    function mapPosition(x, z) {

        return {
            x: 100 + x * 2,
            y: 100 + (z + 25) * 2
        };
    }

    // Enemy markers

    enemies.forEach(enemy => {

        const p = mapPosition(
            enemy.position.x,
            enemy.position.z
        );

        ctx.beginPath();

        ctx.fillStyle = "#ff3030";
        ctx.shadowColor = "red";
        ctx.shadowBlur = 8;

        ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
    });

    // Target markers

    targets.forEach(target => {

        const p = mapPosition(
            target.position.x,
            target.position.z
        );

        ctx.beginPath();
        ctx.fillStyle = "#ffe17b";
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();
    });

    // Player marker

    const player = mapPosition(
        camera.position.x,
        camera.position.z
    );

    ctx.beginPath();

    ctx.fillStyle = "#4aff8c";
    ctx.shadowColor = "#4aff8c";
    ctx.shadowBlur = 10;

    ctx.arc(player.x, player.y, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;

    // Player direction

    ctx.strokeStyle = "#4aff8c";
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(player.x, player.y);

    ctx.lineTo(
        player.x - Math.sin(yaw) * 15,
        player.y - Math.cos(yaw) * 15
    );

    ctx.stroke();

    // Map border

    ctx.strokeStyle = "#ffffff80";
    ctx.strokeRect(0, 0, 200, 200);
}

// ==========================================
// 24. PLAYER MOVEMENT
// ==========================================

function movePlayer(delta) {

    if (!running || paused) return;

    const speed = 7 * delta;

    const forward = new THREE.Vector3(
        -Math.sin(yaw),
        0,
        -Math.cos(yaw)
    );

    const right = new THREE.Vector3(
        Math.cos(yaw),
        0,
        -Math.sin(yaw)
    );

    if (keys["KeyW"]) {
        camera.position.addScaledVector(forward, speed);
    }

    if (keys["KeyS"]) {
        camera.position.addScaledVector(forward, -speed);
    }

    if (keys["KeyA"]) {
        camera.position.addScaledVector(right, -speed);
    }

    if (keys["KeyD"]) {
        camera.position.addScaledVector(right, speed);
    }

    camera.position.x = THREE.MathUtils.clamp(
        camera.position.x, -48, 48
    );

    camera.position.z = THREE.MathUtils.clamp(
        camera.position.z, -70, 15
    );

    camera.position.y = THREE.MathUtils.clamp(
        camera.position.y, 1.3, 3.5
    );
}

// ==========================================
// 25. MOUSE LOOK
// ==========================================

document.addEventListener("mousemove", event => {

    if (!running || paused) return;

    if (document.pointerLockElement !== renderer.domElement) {
        return;
    }

    const sensitivity = scoped ? 0.001 : 0.002;

    yaw -= event.movementX * sensitivity;
    pitch -= event.movementY * sensitivity;

    pitch = THREE.MathUtils.clamp(
        pitch, -1.15, 1.15
    );

    camera.rotation.order = "YXZ";
    camera.rotation.y = yaw;
    camera.rotation.x = pitch;
});

// ==========================================
// 26. KEYBOARD CONTROLS
// ==========================================

document.addEventListener("keydown", event => {

    keys[event.code] = true;

    if (event.code === "KeyR") {
        reload();
    }
});

document.addEventListener("keyup", event => {
    keys[event.code] = false;
});

// ==========================================
// 27. MOUSE SHOOTING AND SCOPE
// ==========================================

renderer.domElement.addEventListener("mousedown", event => {

    if (!running || paused) return;

    if (event.button === 0) {
        shoot();
    }

    if (event.button === 2) {

        scoped = true;

        camera.fov = 35;
        camera.updateProjectionMatrix();

        document.getElementById("scopeOverlay").style.display =
            "block";
    }
});

document.addEventListener("mouseup", event => {

    if (event.button === 2) {

        scoped = false;

        camera.fov = 70;
        camera.updateProjectionMatrix();

        document.getElementById("scopeOverlay").style.display =
            "none";
    }
});

document.addEventListener("contextmenu", event => {
    event.preventDefault();
});

// ==========================================
// 28. GAME TIMER
// ==========================================

function startTimer() {

    clearInterval(timerInterval);

    timerInterval = setInterval(() => {

        if (!running || paused) return;

        timeLeft--;

        updateHUD();

        if (timeLeft <= 0) {
            endGame();
        }

    }, 1000);
}

// ==========================================
// 29. START GAME
// ==========================================

function startGame() {

    score = 0;
    level = 1;
    timeLeft = 90;

    ammo = maxAmmo;

    playerHealth = 100;

    shots = 0;
    hits = 0;

    running = true;
    paused = false;
    scoped = false;
    isReloading = false;

    yaw = 0;
    pitch = 0;

    camera.position.set(0, 1.7, 8);
    camera.rotation.set(0, 0, 0);

    camera.fov = 70;
    camera.updateProjectionMatrix();

    gun.position.set(0.38, -0.34, -0.75);

    buildEnvironment();

    updateHUD();
    drawMinimap();

    messageScreen.style.display = "none";

    document.getElementById("scopeOverlay").style.display =
        "none";

    document.getElementById("damageOverlay").style.opacity =
        "0";

    renderer.domElement.requestPointerLock();

    startTimer();
}

// ==========================================
// 30. PAUSE AND RESUME
// ==========================================

document.addEventListener("pointerlockchange", () => {

    if (!running) return;

    if (document.pointerLockElement !== renderer.domElement) {

        paused = true;
        scoped = false;

        camera.fov = 70;
        camera.updateProjectionMatrix();

        document.getElementById("scopeOverlay").style.display =
            "none";

        messageScreen.style.display = "flex";

        document.querySelector(".eyebrow").textContent =
            "MISSION PAUSED";

        document.querySelector(".panel h1").innerHTML =
            'GAME <span>PAUSED</span>';

        messageText.textContent =
            "Your mission is paused. Continue when ready.";

        startButton.textContent = "RESUME MISSION ➜";

    } else {

        paused = false;
        messageScreen.style.display = "none";
    }
});

startButton.addEventListener("click", () => {

    if (running && paused) {

        renderer.domElement.requestPointerLock();

    } else {

        startGame();
    }
});

// ==========================================
// 31. GAME OVER
// ==========================================

function endGame() {

    if (!running) return;

    running = false;
    paused = false;
    scoped = false;

    clearInterval(timerInterval);

    if (document.pointerLockElement) {
        document.exitPointerLock();
    }

    camera.fov = 70;
    camera.updateProjectionMatrix();

    document.getElementById("scopeOverlay").style.display =
        "none";

    const accuracy = shots > 0
        ? Math.round((hits / shots) * 100)
        : 0;

    document.querySelector(".eyebrow").textContent =
        "MISSION COMPLETED";

    document.querySelector(".panel h1").innerHTML =
        'GAME <span>OVER</span>';

    messageText.innerHTML =
        "FINAL SCORE: <b>" + score +
        "</b><br>Accuracy: " + accuracy +
        "%<br>Enemies and targets hit: " + hits +
        "<br>Level reached: " + level +
        "<br>Health remaining: " + playerHealth;

    startButton.textContent = "PLAY AGAIN ➜";

    messageScreen.style.display = "flex";

    playTone(400, 0.5);
}

// ==========================================
// 32. WINDOW RESIZE
// ==========================================

window.addEventListener("resize", () => {

    camera.aspect = window.innerWidth / window.innerHeight;

    camera.updateProjectionMatrix();

    renderer.setSize(
        window.innerWidth,
        window.innerHeight
    );

});

// ==========================================
// 33. MAIN ANIMATION LOOP
// ==========================================

function animate() {

    requestAnimationFrame(animate);

    const delta = Math.min(clock.getDelta(), 0.05);
    const now = performance.now();

    if (running && !paused) {

        // Player movement

        movePlayer(delta);

        // Enemy AI

        updateEnemies(delta);

        // Enemy projectiles

        updateEnemyProjectiles(delta);

        // Minimap

        drawMinimap();

        // Rifle recoil recovery

        gun.position.z = THREE.MathUtils.lerp(
            gun.position.z,
            -0.75,
            0.2
        );

        // Muzzle flash

        if (flashEnd && now > flashEnd) {

            flash.visible = false;
            flashLight.intensity = 0;

            flashEnd = 0;
        }
    }

    renderer.render(scene, camera);
}

// ==========================================
// 34. INITIALIZE GAME
// ==========================================

buildEnvironment();

updateHUD();

drawMinimap();

animate();

