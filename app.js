class StructuralSimulation {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        
        this.nodes = [];
        this.beams = [];
        this.loads = [];
        
        this.currentTool = 'node';
        this.currentMaterial = 'wood';
        this.currentMode = 'static';
        
        this.selectedNode = null;
        this.isSimulating = false;
        this.score = 0;
        this.efficiencyScore = 0;
        
        this.budget = 10000;
        this.totalBudget = 10000;
        
        this.gridSize = 30;
        this.showGrid = true;
        
        this.simulationTime = 0;
        this.earthquakeIntensity = 1;
        this.windForce = 300;
        
        this.materials = {
            wood: { E: 10000, maxStress: 40, density: 0.5, cost: 5, color: '#8B4513' },
            steel: { E: 200000, maxStress: 250, density: 7.8, cost: 20, color: '#708090' }
        };
        
        this.achievements = {
            firstBridge: { name: '初出茅庐', icon: '🌉', desc: '完成第一个桥梁', unlocked: false },
            budgetMaster: { name: '预算大师', icon: '💰', desc: '效率超过8 N/元', unlocked: false },
            earthquakeHero: { name: '抗震英雄', icon: '🌋', desc: '通过3级地震测试', unlocked: false },
            windMaster: { name: '御风者', icon: '💨', desc: '通过800N风载测试', unlocked: false },
            steelExpert: { name: '钢铁专家', icon: '🔩', desc: '全钢结构通过测试', unlocked: false },
            minimalist: { name: '极简主义', icon: '🎯', desc: '用少于5根杆件通过测试', unlocked: false }
        };
        
        this.init();
    }
    
    init() {
        this.resizeCanvas();
        this.bindEvents();
        this.render();
        this.updateUI();
    }
    
    resizeCanvas() {
        const container = this.canvas.parentElement;
        this.canvas.width = container.clientWidth;
        this.canvas.height = container.clientHeight;
    }
    
    bindEvents() {
        this.canvas.addEventListener('mousedown', (e) => this.handleMouseDown(e));
        this.canvas.addEventListener('mousemove', (e) => this.handleMouseMove(e));
        this.canvas.addEventListener('mouseup', (e) => this.handleMouseUp(e));
        
        document.getElementById('tool-node').addEventListener('click', () => this.setTool('node'));
        document.getElementById('tool-beam').addEventListener('click', () => this.setTool('beam'));
        document.getElementById('tool-fix').addEventListener('click', () => this.setTool('fix'));
        document.getElementById('tool-load').addEventListener('click', () => this.setTool('load'));
        document.getElementById('tool-delete').addEventListener('click', () => this.setTool('delete'));
        
        document.getElementById('material-wood').addEventListener('click', () => this.setMaterial('wood'));
        document.getElementById('material-steel').addEventListener('click', () => this.setMaterial('steel'));
        
        document.getElementById('mode-static').addEventListener('click', () => this.setMode('static'));
        document.getElementById('mode-earthquake').addEventListener('click', () => this.setMode('earthquake'));
        document.getElementById('mode-wind').addEventListener('click', () => this.setMode('wind'));
        
        document.getElementById('earthquake-slider').addEventListener('input', (e) => {
            this.earthquakeIntensity = parseFloat(e.target.value);
            document.getElementById('earthquake-value').textContent = this.earthquakeIntensity.toFixed(1);
        });
        
        document.getElementById('wind-slider').addEventListener('input', (e) => {
            this.windForce = parseFloat(e.target.value);
            document.getElementById('wind-value').textContent = this.windForce;
        });
        
        document.getElementById('btn-simulate').addEventListener('click', () => this.startSimulation());
        document.getElementById('btn-stop').addEventListener('click', () => this.stopSimulation());
        document.getElementById('btn-reset').addEventListener('click', () => this.reset());
        document.getElementById('btn-save').addEventListener('click', () => this.showSaveModal());
        document.getElementById('btn-load').addEventListener('click', () => this.showLoadModal());
        document.getElementById('btn-challenge').addEventListener('click', () => this.showChallengeModal());
        
        document.getElementById('confirmSave').addEventListener('click', () => this.saveDesign());
        document.getElementById('cancelSave').addEventListener('click', () => this.hideModals());
        document.getElementById('cancelLoad').addEventListener('click', () => this.hideModals());
        document.getElementById('cancelChallenge').addEventListener('click', () => this.hideModals());
        document.getElementById('startChallenge').addEventListener('click', () => this.startChallenge());
        
        window.addEventListener('resize', () => {
            this.resizeCanvas();
            this.render();
        });
    }
    
    setTool(tool) {
        this.currentTool = tool;
        document.querySelectorAll('.tool-section .btn').forEach(btn => btn.classList.remove('active'));
        document.getElementById(`tool-${tool}`).classList.add('active');
        this.selectedNode = null;
    }
    
    setMaterial(material) {
        this.currentMaterial = material;
        document.querySelectorAll('.material-btn').forEach(btn => btn.classList.remove('active'));
        document.getElementById(`material-${material}`).classList.add('active');
    }
    
    setMode(mode) {
        this.currentMode = mode;
        document.querySelectorAll('.mode-btn').forEach(btn => btn.classList.remove('active'));
        const btn = document.getElementById(`mode-${mode}`);
        btn.classList.add('active');
        btn.dataset.mode = mode;
        
        document.getElementById('earthquake-controls').style.display = mode === 'earthquake' ? 'block' : 'none';
        document.getElementById('wind-controls').style.display = mode === 'wind' ? 'block' : 'none';
        
        const modeNames = {
            static: '静态负载',
            earthquake: '地震测试',
            wind: '风载测试'
        };
        document.getElementById('current-mode').textContent = modeNames[mode];
    }
    
    getMousePos(e) {
        const rect = this.canvas.getBoundingClientRect();
        return {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top
        };
    }
    
    snapToGrid(pos) {
        return {
            x: Math.round(pos.x / this.gridSize) * this.gridSize,
            y: Math.round(pos.y / this.gridSize) * this.gridSize
        };
    }
    
    findNodeAtPosition(pos, threshold = 15) {
        return this.nodes.find(node => {
            const dx = node.x - pos.x;
            const dy = node.y - pos.y;
            return Math.sqrt(dx * dx + dy * dy) < threshold;
        });
    }
    
    findBeamAtPosition(pos, threshold = 8) {
        return this.beams.find(beam => {
            const x1 = beam.node1.x;
            const y1 = beam.node1.y;
            const x2 = beam.node2.x;
            const y2 = beam.node2.y;
            
            const A = pos.x - x1;
            const B = pos.y - y1;
            const C = x2 - x1;
            const D = y2 - y1;
            
            const dot = A * C + B * D;
            const lenSq = C * C + D * D;
            let param = -1;
            
            if (lenSq !== 0) param = dot / lenSq;
            
            let xx, yy;
            
            if (param < 0) {
                xx = x1;
                yy = y1;
            } else if (param > 1) {
                xx = x2;
                yy = y2;
            } else {
                xx = x1 + param * C;
                yy = y1 + param * D;
            }
            
            const dx = pos.x - xx;
            const dy = pos.y - yy;
            return Math.sqrt(dx * dx + dy * dy) < threshold;
        });
    }
    
    handleMouseDown(e) {
        if (this.isSimulating) return;
        
        const pos = this.snapToGrid(this.getMousePos(e));
        const nodeAtPos = this.findNodeAtPosition(pos);
        
        switch (this.currentTool) {
            case 'node':
                if (!nodeAtPos) {
                    this.addNode(pos.x, pos.y);
                }
                break;
                
            case 'beam':
                if (nodeAtPos) {
                    if (!this.selectedNode) {
                        this.selectedNode = nodeAtPos;
                    } else if (this.selectedNode !== nodeAtPos) {
                        this.addBeam(this.selectedNode, nodeAtPos);
                        this.selectedNode = null;
                    }
                }
                break;
                
            case 'fix':
                if (nodeAtPos) {
                    nodeAtPos.fixed = !nodeAtPos.fixed;
                    this.render();
                }
                break;
                
            case 'load':
                if (nodeAtPos) {
                    this.addLoad(nodeAtPos);
                }
                break;
                
            case 'delete':
                if (nodeAtPos) {
                    this.deleteNode(nodeAtPos);
                } else {
                    const pos = this.snapToGrid(this.getMousePos(e));
                    const clickedBeam = this.findBeamAtPosition(pos);
                    if (clickedBeam) {
                        this.deleteBeam(clickedBeam);
                    }
                }
                break;
        }
        
        this.updateUI();
        this.render();
    }
    
    handleMouseMove(e) {
        this.render();
        
        if (this.isSimulating) return;
        
        const pos = this.snapToGrid(this.getMousePos(e));
        
        if (this.currentTool === 'beam' && this.selectedNode) {
            this.ctx.beginPath();
            this.ctx.moveTo(this.selectedNode.x, this.selectedNode.y);
            this.ctx.lineTo(pos.x, pos.y);
            this.ctx.strokeStyle = 'rgba(78, 205, 196, 0.5)';
            this.ctx.lineWidth = 3;
            this.ctx.setLineDash([5, 5]);
            this.ctx.stroke();
            this.ctx.setLineDash([]);
        }
        
        if (this.currentTool === 'delete') {
            const hoveredBeam = this.findBeamAtPosition(pos);
            if (hoveredBeam) {
                this.ctx.beginPath();
                this.ctx.moveTo(hoveredBeam.node1.x, hoveredBeam.node1.y);
                this.ctx.lineTo(hoveredBeam.node2.x, hoveredBeam.node2.y);
                this.ctx.strokeStyle = 'rgba(255, 100, 100, 0.8)';
                this.ctx.lineWidth = 10;
                this.ctx.stroke();
                
                this.ctx.fillStyle = '#fff';
                this.ctx.font = '12px Arial';
                this.ctx.textAlign = 'center';
                const midX = (hoveredBeam.node1.x + hoveredBeam.node2.x) / 2;
                const midY = (hoveredBeam.node1.y + hoveredBeam.node2.y) / 2;
                this.ctx.fillText('点击删除 (-¥' + Math.round(hoveredBeam.cost * 0.95) + ')', midX, midY - 15);
            }
        }
        
        if (this.currentTool !== 'delete') {
            this.ctx.beginPath();
            this.ctx.arc(pos.x, pos.y, 8, 0, Math.PI * 2);
            this.ctx.strokeStyle = 'rgba(78, 205, 196, 0.5)';
            this.ctx.lineWidth = 2;
            this.ctx.stroke();
        }
    }
    
    handleMouseUp(e) {
    }
    
    addNode(x, y) {
        this.nodes.push({
            id: Date.now(),
            x: x,
            y: y,
            originalX: x,
            originalY: y,
            vx: 0,
            vy: 0,
            fixed: false,
            load: 0
        });
    }
    
    addBeam(node1, node2) {
        const exists = this.beams.some(beam => 
            (beam.node1 === node1 && beam.node2 === node2) ||
            (beam.node1 === node2 && beam.node2 === node1)
        );
        
        if (!exists) {
            const dx = node2.x - node1.x;
            const dy = node2.y - node1.y;
            const length = Math.sqrt(dx * dx + dy * dy);
            
            const MIN_BEAM_LENGTH = 10;
            if (length < MIN_BEAM_LENGTH) {
                this.showStatus('杆件长度过小！⚠️');
                return;
            }
            
            const MIN_ANGLE = 5 * Math.PI / 180;
            const angle = Math.abs(Math.atan2(dy, dx));
            if (length > 0 && (angle < MIN_ANGLE || Math.abs(angle - Math.PI) < MIN_ANGLE)) {
                this.showStatus('杆件角度过小，可能导致计算不稳定！⚠️');
            }
            
            const material = this.materials[this.currentMaterial];
            const cost = length * material.cost;
            const remainingBudget = this.budget - cost;
            
            if (remainingBudget < 0) {
                this.showStatus(`预算不足！还需 ¥${Math.abs(remainingBudget).toFixed(0)} 💸`);
                return;
            }
            
            if (remainingBudget < this.totalBudget * 0.1) {
                this.showStatus(`警告：剩余预算不足10%！剩余 ¥${remainingBudget.toFixed(0)} ⚠️`);
            } else if (remainingBudget < this.totalBudget * 0.2) {
                this.showStatus(`提示：已使用 ${((1 - remainingBudget/this.totalBudget) * 100).toFixed(0)}% 预算`);
            }
            
            this.budget = remainingBudget;
            
            this.beams.push({
                id: Date.now(),
                node1: node1,
                node2: node2,
                material: this.currentMaterial,
                originalLength: length,
                stress: 0,
                cost: cost
            });
            
            this.updateUI();
        }
    }
    
    addLoad(node) {
        const MAX_LOAD = 2000;
        const LOAD_STEP = 200;
        
        const existingLoad = this.loads.find(l => l.node === node);
        if (existingLoad) {
            if (existingLoad.magnitude >= MAX_LOAD) {
                this.showStatus(`已达到最大载荷 ${MAX_LOAD}N！⚠️`);
                return;
            }
            existingLoad.magnitude = Math.min(existingLoad.magnitude + LOAD_STEP, MAX_LOAD);
            node.load = existingLoad.magnitude;
        } else {
            this.loads.push({
                node: node,
                magnitude: LOAD_STEP
            });
            node.load = LOAD_STEP;
        }
        
        this.showStatus(`已施加 ${node.load}N 载荷`);
    }
    
    deleteBeam(beam) {
        const beamIndex = this.beams.indexOf(beam);
        if (beamIndex >= 0) {
            const refund = beam.cost * 0.95;
            this.budget = Math.min(this.budget + refund, this.totalBudget);
            this.beams.splice(beamIndex, 1);
            this.updateUI();
            this.render();
        }
    }
    
    deleteNode(node) {
        const totalRefund = this.beams
            .filter(beam => beam.node1 === node || beam.node2 === node)
            .reduce((sum, beam) => sum + beam.cost * 0.95, 0);
        
        this.budget = Math.min(this.budget + totalRefund, this.totalBudget);
        
        this.beams = this.beams.filter(beam => 
            beam.node1 !== node && beam.node2 !== node
        );
        
        this.loads = this.loads.filter(l => l.node !== node);
        this.nodes = this.nodes.filter(n => n !== node);
        
        this.updateUI();
        this.render();
        
        if (totalRefund > 0) {
            this.showStatus(`已退还 ¥${Math.round(totalRefund)} 💰`);
        }
    }
    
    startSimulation() {
        if (this.nodes.length < 2) {
            this.showStatus('需要至少2个节点！');
            return;
        }
        
        const fixedNodes = this.nodes.filter(n => n.fixed);
        if (fixedNodes.length === 0) {
            this.showStatus('需要至少1个固定节点！');
            return;
        }
        
        this.isSimulating = true;
        this.simulationTime = 0;
        document.getElementById('btn-simulate').disabled = true;
        document.getElementById('btn-stop').disabled = false;
        
        this.nodes.forEach(node => {
            node.x = node.originalX;
            node.y = node.originalY;
            node.vx = 0;
            node.vy = 0;
        });
        
        this.beams.forEach(beam => {
            beam.stress = 0;
            beam.broken = false;
        });
        
        this.simulate();
    }
    
    stopSimulation() {
        this.isSimulating = false;
        document.getElementById('btn-simulate').disabled = false;
        document.getElementById('btn-stop').disabled = true;
        
        this.nodes.forEach(node => {
            node.x = node.originalX;
            node.y = node.originalY;
        });
        
        this.render();
    }
    
    reset() {
        this.stopSimulation();
        this.nodes = [];
        this.beams = [];
        this.loads = [];
        this.score = 0;
        this.efficiencyScore = 0;
        this.budget = this.totalBudget;
        this.selectedNode = null;
        this.updateUI();
        this.render();
    }
    
    simulate() {
        if (!this.isSimulating) return;
        
        const dt = 0.016;
        const damping = 0.98;
        const gravity = 500;
        
        this.simulationTime += dt;
        
        for (let step = 0; step < 5; step++) {
            this.nodes.forEach(node => {
                if (!node.fixed) {
                    let fx = 0;
                    let fy = node.load || 0;
                    fy += gravity;
                    
                    if (this.currentMode === 'earthquake') {
                        const earthquakeFreq = 3 + Math.sin(this.simulationTime * 0.5) * 1;
                        const earthquakeX = Math.sin(this.simulationTime * earthquakeFreq) * 1000 * this.earthquakeIntensity;
                        const earthquakeY = Math.cos(this.simulationTime * earthquakeFreq * 0.7) * 500 * this.earthquakeIntensity;
                        fx += earthquakeX;
                        fy += earthquakeY * 0.5;
                    }
                    
                    if (this.currentMode === 'wind') {
                        const windFreq = 2;
                        const gustFactor = Math.sin(this.simulationTime * windFreq) * 0.4;
                        const turbulence = Math.sin(this.simulationTime * windFreq * 3.7) * 0.2;
                        const windVariation = 0.7 + gustFactor + turbulence;
                        fx += this.windForce * windVariation;
                    }
                    
                    this.beams.forEach(beam => {
                        if (beam.broken) return;
                        
                        let otherNode = null;
                        if (beam.node1 === node) otherNode = beam.node2;
                        else if (beam.node2 === node) otherNode = beam.node1;
                        
                        if (otherNode) {
                            const dx = otherNode.x - node.x;
                            const dy = otherNode.y - node.y;
                            const currentLength = Math.sqrt(dx * dx + dy * dy);
                            
                            const MIN_LENGTH_RATIO = 0.01;
                            const EPSILON = 1e-6;
                            
                            if (currentLength < beam.originalLength * MIN_LENGTH_RATIO || 
                                currentLength < EPSILON) {
                                beam.broken = true;
                                return;
                            }
                            
                            const strain = (currentLength - beam.originalLength) / Math.max(beam.originalLength, EPSILON);
                            
                            const material = this.materials[beam.material];
                            const force = material.E * strain * 0.1;
                            
                            if (!isFinite(force) || Math.abs(force) > 1e10) {
                                beam.broken = true;
                                return;
                            }
                            
                            const nx = dx / currentLength;
                            const ny = dy / currentLength;
                            
                            fx += force * nx;
                            fy += force * ny;
                            
                            const stress = strain * material.E;
                            beam.stress = Math.abs(stress);
                            
                            if (beam.stress > material.maxStress || !isFinite(beam.stress)) {
                                beam.broken = true;
                            }
                        }
                    });
                    
                    node.vx += fx * dt;
                    node.vy += fy * dt;
                    node.vx *= damping;
                    node.vy *= damping;
                    
                    node.x += node.vx * dt;
                    node.y += node.vy * dt;
                }
            });
        }
        
        let allBroken = this.beams.length > 0 && this.beams.every(b => b.broken);
        let maxDisplacement = 0;
        this.nodes.forEach(node => {
            if (!node.fixed) {
                const dx = node.x - node.originalX;
                const dy = node.y - node.originalY;
                maxDisplacement = Math.max(maxDisplacement, Math.sqrt(dx * dx + dy * dy));
            }
        });
        
        if (allBroken || maxDisplacement > 500) {
            this.isSimulating = false;
            document.getElementById('btn-simulate').disabled = false;
            document.getElementById('btn-stop').disabled = true;
            this.showStatus('结构坍塌！💥');
            this.calculateScore(false);
        } else {
            const maxStress = Math.max(...this.beams.map(b => b.stress || 0));
            document.getElementById('max-stress').textContent = maxStress.toFixed(1);
            
            const simulationDuration = this.currentMode === 'static' ? 3000 : 5000;
            if (this.beams.every(b => !b.broken) && maxDisplacement < 50) {
                setTimeout(() => {
                    if (this.isSimulating) {
                        this.isSimulating = false;
                        document.getElementById('btn-simulate').disabled = false;
                        document.getElementById('btn-stop').disabled = true;
                        this.showStatus('结构稳定！✅');
                        this.calculateScore(true);
                        this.checkAchievements();
                    }
                }, simulationDuration);
            }
        }
        
        this.render();
        
        if (this.isSimulating) {
            requestAnimationFrame(() => this.simulate());
        }
    }
    
    calculateScore(success) {
        if (!success) {
            this.score = 0;
            this.efficiencyScore = 0;
        } else {
            let materialCost = 0;
            this.beams.forEach(beam => {
                const material = this.materials[beam.material];
                materialCost += beam.originalLength * material.cost;
            });
            
            const loadSum = this.loads.reduce((sum, l) => sum + l.magnitude, 0);
            const efficiency = loadSum / (materialCost + 1);
            
            this.efficiencyScore = efficiency;
            document.getElementById('efficiency-score').textContent = efficiency.toFixed(2);
            
            let modeMultiplier = 1;
            if (this.currentMode === 'earthquake') modeMultiplier = 1.5;
            if (this.currentMode === 'wind') modeMultiplier = 1.3;
            
            this.score = Math.round((loadSum * 0.1 + efficiency * 100) * modeMultiplier);
        }
        
        document.getElementById('score').textContent = this.score;
    }
    
    calculateEfficiencyRating() {
        let materialCost = 0;
        this.beams.forEach(beam => {
            const material = this.materials[beam.material];
            materialCost += beam.originalLength * material.cost;
        });
        
        const loadSum = this.loads.reduce((sum, l) => sum + l.magnitude, 0);
        const efficiency = loadSum / (materialCost + 1);
        
        let rating = 'C';
        if (efficiency > 8) rating = 'S';
        else if (efficiency > 5) rating = 'A';
        else if (efficiency > 3) rating = 'B';
        
        return { rating, efficiency, materialCost, loadSum };
    }
    
    showStatus(message) {
        const statusEl = document.getElementById('statusMessage');
        statusEl.textContent = message;
        statusEl.classList.add('show');
        
        setTimeout(() => {
            statusEl.classList.remove('show');
        }, 2000);
    }
    
    render() {
        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        if (this.showGrid) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
            ctx.lineWidth = 1;
            
            for (let x = 0; x < this.canvas.width; x += this.gridSize) {
                ctx.beginPath();
                ctx.moveTo(x, 0);
                ctx.lineTo(x, this.canvas.height);
                ctx.stroke();
            }
            
            for (let y = 0; y < this.canvas.height; y += this.gridSize) {
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(this.canvas.width, y);
                ctx.stroke();
            }
        }
        
        if (this.currentMode === 'earthquake' && this.isSimulating) {
            const shakeX = Math.sin(this.simulationTime * 10) * 3 * this.earthquakeIntensity;
            const shakeY = Math.cos(this.simulationTime * 7) * 2 * this.earthquakeIntensity;
            ctx.save();
            ctx.translate(shakeX, shakeY);
            
            ctx.fillStyle = `rgba(255, 107, 107, ${0.05 + this.earthquakeIntensity * 0.03})`;
            ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
            
            ctx.strokeStyle = 'rgba(255, 107, 107, 0.3)';
            ctx.lineWidth = 3;
            for (let i = 0; i < 3; i++) {
                const y = this.canvas.height - 50 - i * 30;
                const waveOffset = Math.sin(this.simulationTime * 5 + i) * 5;
                ctx.beginPath();
                ctx.moveTo(0, y + waveOffset);
                for (let x = 0; x < this.canvas.width; x += 20) {
                    ctx.lineTo(x, y + Math.sin(x * 0.05 + this.simulationTime * 3) * 10 * this.earthquakeIntensity + waveOffset);
                }
                ctx.stroke();
            }
            
            ctx.fillStyle = '#ff6b6b';
            ctx.font = 'bold 24px Arial';
            ctx.textAlign = 'center';
            ctx.fillText(`🌋 地震测试中 - 强度: ${this.earthquakeIntensity.toFixed(1)}级`, this.canvas.width / 2, 50);
            ctx.restore();
        }
        
        if (this.currentMode === 'wind' && this.isSimulating) {
            ctx.fillStyle = `rgba(116, 185, 255, ${0.05 + (this.windForce / 800) * 0.05})`;
            ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
            
            const windSpeed = this.windForce / 300;
            ctx.strokeStyle = 'rgba(116, 185, 255, 0.4)';
            ctx.lineWidth = 2;
            for (let i = 0; i < 8; i++) {
                const y = 80 + i * 80 + Math.sin(this.simulationTime * 2 + i) * 15;
                const xOffset = (this.simulationTime * 100 * windSpeed + i * 50) % (this.canvas.width + 100) - 50;
                ctx.beginPath();
                ctx.moveTo(xOffset, y);
                ctx.lineTo(xOffset + 50 + windSpeed * 20, y);
                ctx.lineTo(xOffset + 40 + windSpeed * 20, y - 8);
                ctx.moveTo(xOffset + 50 + windSpeed * 20, y);
                ctx.lineTo(xOffset + 40 + windSpeed * 20, y + 8);
                ctx.stroke();
            }
            
            ctx.fillStyle = '#74b9ff';
            ctx.font = 'bold 24px Arial';
            ctx.textAlign = 'center';
            ctx.fillText(`💨 风载测试中 - 风力: ${this.windForce}N`, this.canvas.width / 2, 50);
        }
        
        this.beams.forEach(beam => {
            const material = this.materials[beam.material];
            
            ctx.beginPath();
            ctx.moveTo(beam.node1.x, beam.node1.y);
            ctx.lineTo(beam.node2.x, beam.node2.y);
            
            if (beam.broken) {
                ctx.strokeStyle = '#ff4444';
                ctx.lineWidth = 2;
                ctx.setLineDash([5, 5]);
            } else {
                const stressRatio = beam.stress / material.maxStress;
                const r = Math.min(255, Math.floor(stressRatio * 255));
                const g = Math.floor((1 - stressRatio) * 200);
                ctx.strokeStyle = `rgb(${r}, ${g}, 50)`;
                ctx.lineWidth = 6;
                ctx.setLineDash([]);
            }
            
            ctx.stroke();
            ctx.setLineDash([]);
        });
        
        this.nodes.forEach(node => {
            ctx.beginPath();
            
            if (node.fixed) {
                ctx.fillStyle = '#4ecdc4';
                ctx.fillRect(node.x - 10, node.y - 10, 20, 20);
                
                ctx.fillStyle = '#333';
                ctx.fillRect(node.x - 15, node.y + 8, 30, 8);
                for (let i = -1; i <= 1; i++) {
                    ctx.beginPath();
                    ctx.moveTo(node.x + i * 8, node.y + 16);
                    ctx.lineTo(node.x + i * 8 - 4, node.y + 24);
                    ctx.lineTo(node.x + i * 8 + 4, node.y + 24);
                    ctx.fill();
                }
            } else {
                ctx.arc(node.x, node.y, 10, 0, Math.PI * 2);
                ctx.fillStyle = '#fff';
                ctx.fill();
                ctx.strokeStyle = '#4ecdc4';
                ctx.lineWidth = 2;
                ctx.stroke();
            }
            
            if (node.load > 0) {
                ctx.fillStyle = '#ff6b6b';
                ctx.beginPath();
                ctx.moveTo(node.x, node.y + 20);
                ctx.lineTo(node.x - 10, node.y + 35);
                ctx.lineTo(node.x + 10, node.y + 35);
                ctx.closePath();
                ctx.fill();
                
                ctx.fillStyle = '#fff';
                ctx.font = '10px Arial';
                ctx.textAlign = 'center';
                ctx.fillText(`${node.load}N`, node.x, node.y + 48);
            }
        });
        
        if (this.selectedNode) {
            ctx.beginPath();
            ctx.arc(this.selectedNode.x, this.selectedNode.y, 15, 0, Math.PI * 2);
            ctx.strokeStyle = '#ffeb3b';
            ctx.lineWidth = 3;
            ctx.stroke();
        }
    }
    
    updateUI() {
        document.getElementById('node-count').textContent = this.nodes.length;
        document.getElementById('beam-count').textContent = this.beams.length;
        document.getElementById('budget').textContent = Math.round(this.budget);
        document.getElementById('budget-total').textContent = this.totalBudget;
        
        let totalCost = 0;
        this.beams.forEach(beam => {
            totalCost += beam.cost;
        });
        document.getElementById('material-cost').textContent = '¥' + Math.round(totalCost);
        
        const budgetDisplay = document.querySelector('.budget-display');
        if (this.budget < this.totalBudget * 0.2) {
            budgetDisplay.classList.add('warning');
        } else {
            budgetDisplay.classList.remove('warning');
        }
    }
    
    showSaveModal() {
        document.getElementById('saveModal').classList.add('show');
        document.getElementById('designName').value = '';
        document.getElementById('designName').focus();
    }
    
    showLoadModal() {
        this.loadDesigns();
        document.getElementById('loadModal').classList.add('show');
    }
    
    checkAchievements() {
        const { efficiency, materialCost, loadSum } = this.calculateEfficiencyRating();
        
        if (!this.achievements.firstBridge.unlocked && loadSum > 0) {
            this.achievements.firstBridge.unlocked = true;
            this.showStatus('🎉 解锁成就：初出茅庐！');
        }
        
        if (!this.achievements.budgetMaster.unlocked && efficiency > 8) {
            this.achievements.budgetMaster.unlocked = true;
            this.showStatus('🎉 解锁成就：预算大师！');
        }
        
        if (!this.achievements.earthquakeHero.unlocked && 
            this.currentMode === 'earthquake' && 
            this.earthquakeIntensity >= 3) {
            this.achievements.earthquakeHero.unlocked = true;
            this.showStatus('🎉 解锁成就：抗震英雄！');
        }
        
        if (!this.achievements.windMaster.unlocked && 
            this.currentMode === 'wind' && 
            this.windForce >= 800) {
            this.achievements.windMaster.unlocked = true;
            this.showStatus('🎉 解锁成就：御风者！');
        }
        
        if (!this.achievements.steelExpert.unlocked && 
            this.beams.length > 0 && 
            this.beams.every(b => b.material === 'steel')) {
            this.achievements.steelExpert.unlocked = true;
            this.showStatus('🎉 解锁成就：钢铁专家！');
        }
        
        if (!this.achievements.minimalist.unlocked && this.beams.length < 5) {
            this.achievements.minimalist.unlocked = true;
            this.showStatus('🎉 解锁成就：极简主义！');
        }
        
        this.saveAchievements();
    }
    
    saveAchievements() {
        const achievementsData = {};
        for (const key in this.achievements) {
            achievementsData[key] = { unlocked: this.achievements[key].unlocked };
        }
        localStorage.setItem('structuralAchievements', JSON.stringify(achievementsData));
    }
    
    loadAchievements() {
        const saved = localStorage.getItem('structuralAchievements');
        if (saved) {
            const data = JSON.parse(saved);
            for (const key in data) {
                if (this.achievements[key]) {
                    this.achievements[key].unlocked = data[key].unlocked;
                }
            }
        }
    }
    
    renderAchievements() {
        const grid = document.getElementById('achievementsGrid');
        grid.innerHTML = '';
        
        for (const key in this.achievements) {
            const ach = this.achievements[key];
            const div = document.createElement('div');
            div.className = `achievement-item ${ach.unlocked ? 'unlocked' : 'locked'}`;
            div.innerHTML = `
                <div class="achievement-icon">${ach.icon}</div>
                <div class="achievement-name">${ach.name}</div>
            `;
            div.title = ach.desc;
            grid.appendChild(div);
        }
    }
    
    showChallengeModal() {
        this.loadAchievements();
        this.renderAchievements();
        
        const { rating, efficiency, materialCost, loadSum } = this.calculateEfficiencyRating();
        
        document.getElementById('efficiency-rating').textContent = rating;
        document.getElementById('efficiency-rating').className = `target-value rating-${rating}`;
        document.getElementById('material-efficiency').textContent = efficiency.toFixed(2) + ' N/元';
        
        const resultEl = document.getElementById('challengeResult');
        if (this.beams.length > 0 && loadSum >= 2000) {
            resultEl.innerHTML = `
                <div style="text-align:center;">
                    <div class="rating-${rating}" style="font-size:28px;">评级: ${rating}</div>
                    <div style="margin-top:15px;color:rgba(255,255,255,0.8);line-height:1.8;">
                        🏗️ 结构效率: ${efficiency.toFixed(2)} N/元<br>
                        💰 材料成本: ¥${Math.round(materialCost)}<br>
                        📦 承载负载: ${loadSum}N<br>
                        📊 预算使用率: ${((materialCost / this.totalBudget) * 100).toFixed(1)}%
                    </div>
                </div>
            `;
            resultEl.classList.add('show');
        } else {
            resultEl.classList.remove('show');
        }
        
        document.getElementById('challengeModal').classList.add('show');
    }
    
    hideModals() {
        document.getElementById('saveModal').classList.remove('show');
        document.getElementById('loadModal').classList.remove('show');
        document.getElementById('challengeModal').classList.remove('show');
    }
    
    startChallenge() {
        this.hideModals();
        this.reset();
        this.showStatus('挑战开始！在预算内建造最优结构 🏗️');
    }
    
    async saveDesign() {
        const name = document.getElementById('designName').value.trim();
        if (!name) {
            this.showStatus('请输入设计名称！');
            return;
        }
        
        const design = {
            name: name,
            date: new Date().toISOString(),
            nodes: this.nodes.map(n => ({
                x: n.originalX,
                y: n.originalY,
                fixed: n.fixed,
                load: n.load
            })),
            beams: this.beams.map(b => ({
                node1Index: this.nodes.indexOf(b.node1),
                node2Index: this.nodes.indexOf(b.node2),
                material: b.material
            })),
            score: this.score,
            efficiency: this.efficiencyScore,
            mode: this.currentMode
        };
        
        try {
            const response = await fetch('http://localhost:3001/api/designs', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(design)
            });
            
            if (response.ok) {
                this.showStatus('设计保存成功！✅');
                this.hideModals();
            } else {
                throw new Error('保存失败');
            }
        } catch (error) {
            console.error('保存错误:', error);
            this.saveToLocalStorage(design);
            this.showStatus('已保存到本地存储');
            this.hideModals();
        }
    }
    
    saveToLocalStorage(design) {
        let designs = JSON.parse(localStorage.getItem('structuralDesigns') || '[]');
        designs.push(design);
        localStorage.setItem('structuralDesigns', JSON.stringify(designs));
    }
    
    async loadDesigns() {
        const listContainer = document.getElementById('designList');
        listContainer.innerHTML = '<div style="text-align:center;padding:20px;">加载中...</div>';
        
        try {
            const response = await fetch('http://localhost:3001/api/designs');
            if (response.ok) {
                const designs = await response.json();
                this.renderDesignList(designs);
            } else {
                throw new Error('加载失败');
            }
        } catch (error) {
            const designs = JSON.parse(localStorage.getItem('structuralDesigns') || '[]');
            this.renderDesignList(designs);
        }
    }
    
    renderDesignList(designs) {
        const listContainer = document.getElementById('designList');
        
        if (designs.length === 0) {
            listContainer.innerHTML = '<div style="text-align:center;padding:20px;color:rgba(255,255,255,0.5);">暂无保存的设计</div>';
            return;
        }
        
        const modeNames = {
            static: '静态',
            earthquake: '地震',
            wind: '风载'
        };
        
        listContainer.innerHTML = designs.map((design, index) => `
            <div class="design-item" data-index="${index}">
                <div class="design-name">${design.name}</div>
                <div class="design-date">${new Date(design.date).toLocaleString()}</div>
                <div style="font-size:12px;color:#4ecdc4;margin-top:5px;">
                    得分: ${design.score || 0} | 模式: ${modeNames[design.mode] || '静态'}
                </div>
            </div>
        `).join('');
        
        listContainer.querySelectorAll('.design-item').forEach(item => {
            item.addEventListener('click', () => {
                const index = parseInt(item.dataset.index);
                this.loadDesign(designs[index]);
            });
        });
    }
    
    loadDesign(design) {
        this.reset();
        
        design.nodes.forEach(n => {
            this.addNode(n.x, n.y);
            const node = this.nodes[this.nodes.length - 1];
            node.fixed = n.fixed;
            node.load = n.load || 0;
            
            if (node.load > 0) {
                this.loads.push({ node: node, magnitude: node.load });
            }
        });
        
        design.beams.forEach(b => {
            if (this.nodes[b.node1Index] && this.nodes[b.node2Index]) {
                const dx = this.nodes[b.node2Index].x - this.nodes[b.node1Index].x;
                const dy = this.nodes[b.node2Index].y - this.nodes[b.node1Index].y;
                const length = Math.sqrt(dx * dx + dy * dy);
                const material = this.materials[b.material];
                const cost = length * material.cost;
                
                this.budget -= cost;
                
                this.beams.push({
                    id: Date.now() + Math.random(),
                    node1: this.nodes[b.node1Index],
                    node2: this.nodes[b.node2Index],
                    material: b.material,
                    originalLength: length,
                    stress: 0,
                    cost: cost
                });
            }
        });
        
        this.score = design.score || 0;
        document.getElementById('score').textContent = this.score;
        
        if (design.mode) {
            this.setMode(design.mode);
        }
        
        this.hideModals();
        this.updateUI();
        this.render();
        this.showStatus('设计加载成功！✅');
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new StructuralSimulation();
});