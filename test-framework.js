class TestFramework {
    constructor() {
        this.suites = [];
        this.results = [];
        this.currentSuite = null;
    }

    describe(name, fn) {
        this.currentSuite = {
            name: name,
            tests: [],
            passed: 0,
            failed: 0
        };
        fn();
        this.suites.push(this.currentSuite);
        this.currentSuite = null;
    }

    it(name, fn, description = '') {
        if (this.currentSuite) {
            this.currentSuite.tests.push({
                name: name,
                description: description,
                fn: fn,
                status: 'pending',
                details: []
            });
        }
    }

    async runTest(test) {
        test.status = 'running';
        test.details = [];
        test.error = null;
        this.updateUI();

        const startTime = performance.now();
        
        try {
            await test.fn();
            test.status = 'pass';
            test.details.push(`✓ 测试通过 (${(performance.now() - startTime).toFixed(2)}ms)`);
            return true;
        } catch (error) {
            test.status = 'fail';
            test.error = error.message;
            test.details.push(`✗ 测试失败: ${error.message}`);
            test.details.push(`  位置: ${error.stack?.split('\n')[1] || '未知'}`);
            return false;
        } finally {
            this.updateUI();
        }
    }

    async runSuite(suite) {
        suite.passed = 0;
        suite.failed = 0;
        
        for (const test of suite.tests) {
            const success = await this.runTest(test);
            if (success) suite.passed++;
            else suite.failed++;
        }
    }

    async runAll() {
        this.results = [];
        
        for (const suite of this.suites) {
            await this.runSuite(suite);
        }
        
        this.updateSummary();
    }

    async runSuiteByName(name) {
        const suite = this.suites.find(s => s.name === name);
        if (suite) {
            await this.runSuite(suite);
            this.updateSummary();
        }
    }

    updateSummary() {
        const total = this.suites.reduce((sum, s) => sum + s.tests.length, 0);
        const passed = this.suites.reduce((sum, s) => sum + s.passed, 0);
        const failed = this.suites.reduce((sum, s) => sum + s.failed, 0);
        
        document.getElementById('totalTests').textContent = total;
        document.getElementById('passedTests').textContent = passed;
        document.getElementById('failedTests').textContent = failed;
        document.getElementById('passRate').textContent = total > 0 ? `${((passed / total) * 100).toFixed(1)}%` : '-';
        
        const progress = total > 0 ? ((passed + failed) / total) * 100 : 0;
        document.getElementById('progressFill').style.width = `${progress}%`;
    }

    updateUI() {
        const container = document.getElementById('testSuites');
        container.innerHTML = '';

        this.suites.forEach(suite => {
            const suiteEl = document.createElement('div');
            suiteEl.className = 'test-suite';
            
            const totalTests = suite.tests.length;
            const completedTests = suite.passed + suite.failed;
            
            suiteEl.innerHTML = `
                <div class="suite-title" onclick="toggleSuite(this)">
                    ${suite.name} 
                    <span style="font-size:14px;font-weight:normal">
                        (${suite.passed}/${totalTests} 通过)
                    </span>
                </div>
                <div class="test-cases">
                    ${suite.tests.map(test => `
                        <div class="test-case ${test.status}">
                            <div class="test-header">
                                <span class="test-name">${test.name}</span>
                                <span class="test-status ${test.status}">
                                    ${test.status === 'running' ? '运行中...' : 
                                      test.status === 'pass' ? '通过' : 
                                      test.status === 'fail' ? '失败' : '待运行'}
                                </span>
                            </div>
                            ${test.description ? `<div class="test-description">${test.description}</div>` : ''}
                            ${test.details.length > 0 ? `
                                <div class="test-details">${test.details.join('\n')}</div>
                            ` : ''}
                        </div>
                    `).join('')}
                </div>
            `;
            
            container.appendChild(suiteEl);
        });

        this.updateSummary();
    }

    reset() {
        this.suites.forEach(suite => {
            suite.passed = 0;
            suite.failed = 0;
            suite.tests.forEach(test => {
                test.status = 'pending';
                test.details = [];
                test.error = null;
            });
        });
        this.updateUI();
    }

    exportResults() {
        const results = {
            timestamp: new Date().toISOString(),
            summary: {
                total: this.suites.reduce((sum, s) => sum + s.tests.length, 0),
                passed: this.suites.reduce((sum, s) => sum + s.passed, 0),
                failed: this.suites.reduce((sum, s) => sum + s.failed, 0)
            },
            suites: this.suites.map(s => ({
                name: s.name,
                passed: s.passed,
                failed: s.failed,
                tests: s.tests.map(t => ({
                    name: t.name,
                    status: t.status,
                    details: t.details
                }))
            }))
        };
        
        const blob = new Blob([JSON.stringify(results, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `test-results-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);
    }
}

function expect(actual) {
    return {
        toBe(expected) {
            if (actual !== expected) {
                throw new Error(`期望 ${expected}，但得到 ${actual}`);
            }
        },
        toEqual(expected) {
            if (JSON.stringify(actual) !== JSON.stringify(expected)) {
                throw new Error(`期望 ${JSON.stringify(expected)}，但得到 ${JSON.stringify(actual)}`);
            }
        },
        toBeCloseTo(expected, precision = 2) {
            const diff = Math.abs(actual - expected);
            if (diff > Math.pow(10, -precision)) {
                throw new Error(`期望接近 ${expected}，但得到 ${actual}（差值 ${diff}）`);
            }
        },
        toBeGreaterThan(expected) {
            if (actual <= expected) {
                throw new Error(`期望大于 ${expected}，但得到 ${actual}`);
            }
        },
        toBeLessThan(expected) {
            if (actual >= expected) {
                throw new Error(`期望小于 ${expected}，但得到 ${actual}`);
            }
        },
        toBeWithinRange(min, max) {
            if (actual < min || actual > max) {
                throw new Error(`期望在 [${min}, ${max}] 范围内，但得到 ${actual}`);
            }
        },
        toBeTruthy() {
            if (!actual) {
                throw new Error(`期望为真值，但得到 ${actual}`);
            }
        },
        toBeFalsy() {
            if (actual) {
                throw new Error(`期望为假值，但得到 ${actual}`);
            }
        },
        toHaveLength(length) {
            if (actual.length !== length) {
                throw new Error(`期望长度为 ${length}，但得到 ${actual.length}`);
            }
        }
    };
}

const tf = new TestFramework();

function toggleSuite(element) {
    element.classList.toggle('collapsed');
    element.nextElementSibling.classList.toggle('collapsed');
}

function runAllTests() {
    tf.runAll();
}

function runStaticTests() {
    tf.runSuiteByName('静定结构测试');
    tf.runSuiteByName('超静定结构测试');
}

function runMaterialTests() {
    tf.runSuiteByName('材料性能测试');
}

function runVibrationTests() {
    tf.runSuiteByName('振动模态测试');
}

function runStabilityTests() {
    tf.runSuiteByName('边界条件与数值稳定性测试');
    tf.runSuiteByName('错误处理与边界情况测试');
}

function resetTests() {
    tf.reset();
}

function exportResults() {
    tf.exportResults();
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

class StructureVisualizer {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
    }

    clear() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.ctx.fillStyle = '#0f0f23';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }

    drawGrid() {
        this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
        this.ctx.lineWidth = 1;
        for (let x = 0; x < this.canvas.width; x += 30) {
            this.ctx.beginPath();
            this.ctx.moveTo(x, 0);
            this.ctx.lineTo(x, this.canvas.height);
            this.ctx.stroke();
        }
        for (let y = 0; y < this.canvas.height; y += 30) {
            this.ctx.beginPath();
            this.ctx.moveTo(0, y);
            this.ctx.lineTo(this.canvas.width, y);
            this.ctx.stroke();
        }
    }

    drawStructure(nodes, beams, title = '') {
        this.clear();
        this.drawGrid();

        const centerX = this.canvas.width / 2;
        const centerY = this.canvas.height / 2;

        beams.forEach(beam => {
            const n1 = nodes.find(n => n.id === beam.node1Id);
            const n2 = nodes.find(n => n.id === beam.node2Id);
            
            if (n1 && n2) {
                this.ctx.beginPath();
                this.ctx.moveTo(centerX + n1.x * 50, centerY - n1.y * 50);
                this.ctx.lineTo(centerX + n2.x * 50, centerY - n2.y * 50);
                
                const stressRatio = beam.stress ? Math.min(beam.stress / (beam.maxStress || 100), 1) : 0;
                const r = Math.floor(stressRatio * 255);
                const g = Math.floor((1 - stressRatio) * 200);
                this.ctx.strokeStyle = `rgb(${r}, ${g}, 50)`;
                this.ctx.lineWidth = 4;
                this.ctx.stroke();
            }
        });

        nodes.forEach(node => {
            this.ctx.beginPath();
            
            const x = centerX + node.x * 50;
            const y = centerY - node.y * 50;
            
            if (node.fixed) {
                this.ctx.fillStyle = '#4ecdc4';
                this.ctx.fillRect(x - 8, y - 8, 16, 16);
            } else {
                this.ctx.arc(x, y, 8, 0, Math.PI * 2);
                this.ctx.fillStyle = node.load ? '#ff6b6b' : '#fff';
                this.ctx.fill();
                this.ctx.strokeStyle = '#4ecdc4';
                this.ctx.lineWidth = 2;
                this.ctx.stroke();
            }

            if (node.load) {
                this.ctx.beginPath();
                this.ctx.moveTo(x, y + 12);
                this.ctx.lineTo(x - 6, y + 22);
                this.ctx.lineTo(x + 6, y + 22);
                this.ctx.closePath();
                this.ctx.fillStyle = '#ff6b6b';
                this.ctx.fill();
            }
        });

        if (title) {
            this.ctx.fillStyle = '#4ecdc4';
            this.ctx.font = '16px Arial';
            this.ctx.textAlign = 'center';
            this.ctx.fillText(title, this.canvas.width / 2, 30);
        }
    }

    drawDeformed(nodes, beams, scale = 1) {
        const centerX = this.canvas.width / 2;
        const centerY = this.canvas.height / 2;

        beams.forEach(beam => {
            const n1 = nodes.find(n => n.id === beam.node1Id);
            const n2 = nodes.find(n => n.id === beam.node2Id);
            
            if (n1 && n2) {
                this.ctx.beginPath();
                this.ctx.moveTo(
                    centerX + (n1.x + (n1.dx || 0) * scale) * 50,
                    centerY - (n1.y + (n1.dy || 0) * scale) * 50
                );
                this.ctx.lineTo(
                    centerX + (n2.x + (n2.dx || 0) * scale) * 50,
                    centerY - (n2.y + (n2.dy || 0) * scale) * 50
                );
                
                this.ctx.strokeStyle = 'rgba(255, 107, 107, 0.5)';
                this.ctx.lineWidth = 2;
                this.ctx.setLineDash([5, 5]);
                this.ctx.stroke();
                this.ctx.setLineDash([]);
            }
        });
    }
}

const visualizer = new StructureVisualizer('testCanvas');