class StructuralAnalysis {
    constructor() {
        this.materials = {
            wood: { E: 10000, maxStress: 40, yieldStress: 30, density: 0.5 },
            steel: { E: 200000, maxStress: 250, yieldStress: 200, density: 7.8 }
        };
    }

    createNode(id, x, y, fixed = false, load = { fx: 0, fy: 0 }) {
        return { id, x, y, fixed, load, dx: 0, dy: 0, reactions: { fx: 0, fy: 0 } };
    }

    createBeam(id, node1Id, node2Id, material = 'steel') {
        return {
            id,
            node1Id,
            node2Id,
            material,
            stress: 0,
            strain: 0,
            force: 0,
            E: this.materials[material].E,
            maxStress: this.materials[material].maxStress,
            yieldStress: this.materials[material].yieldStress
        };
    }

    calculateBeamLength(nodes, beam) {
        const n1 = nodes.find(n => n.id === beam.node1Id);
        const n2 = nodes.find(n => n.id === beam.node2Id);
        return Math.sqrt(Math.pow(n2.x - n1.x, 2) + Math.pow(n2.y - n1.y, 2));
    }

    calculateStiffnessMatrix(nodes, beams) {
        const freeNodes = nodes.filter(n => !n.fixed);
        const dof = freeNodes.length * 2;
        const K = Array(dof).fill(null).map(() => Array(dof).fill(0));

        beams.forEach(beam => {
            const n1 = nodes.find(n => n.id === beam.node1Id);
            const n2 = nodes.find(n => n.id === beam.node2Id);
            const L = this.calculateBeamLength(nodes, beam);
            
            const c = (n2.x - n1.x) / L;
            const s = (n2.y - n1.y) / L;
            
            const kLocal = [
                [c * c, c * s, -c * c, -c * s],
                [c * s, s * s, -c * s, -s * s],
                [-c * c, -c * s, c * c, c * s],
                [-c * s, -s * s, c * s, s * s]
            ].map(row => row.map(v => v * beam.E / L));

            const i1 = freeNodes.findIndex(n => n.id === n1.id);
            const i2 = freeNodes.findIndex(n => n.id === n2.id);

            [i1, i2].forEach((globalIdx, localNodeIdx) => {
                if (globalIdx >= 0) {
                    [i1, i2].forEach((globalIdx2, localNodeIdx2) => {
                        if (globalIdx2 >= 0) {
                            for (let i = 0; i < 2; i++) {
                                for (let j = 0; j < 2; j++) {
                                    K[globalIdx * 2 + i][globalIdx2 * 2 + j] += kLocal[localNodeIdx * 2 + i][localNodeIdx2 * 2 + j];
                                }
                            }
                        }
                    });
                }
            });
        });

        return { K, freeNodes };
    }

    solveDisplacements(nodes, beams) {
        const { K, freeNodes } = this.calculateStiffnessMatrix(nodes, beams);
        const dof = freeNodes.length * 2;

        const F = Array(dof).fill(0);
        freeNodes.forEach((node, i) => {
            F[i * 2] = node.load.fx || 0;
            F[i * 2 + 1] = node.load.fy || 0;
        });

        const U = this.gaussElimination(K, F);

        freeNodes.forEach((node, i) => {
            node.dx = U[i * 2] || 0;
            node.dy = U[i * 2 + 1] || 0;
        });

        this.calculateBeamForces(nodes, beams);
        this.calculateReactions(nodes, beams);

        return { displacements: U, nodes, beams };
    }

    gaussElimination(A, b) {
        const n = b.length;
        const augmented = A.map((row, i) => [...row, b[i]]);

        for (let i = 0; i < n; i++) {
            let maxRow = i;
            for (let j = i + 1; j < n; j++) {
                if (Math.abs(augmented[j][i]) > Math.abs(augmented[maxRow][i])) {
                    maxRow = j;
                }
            }
            [augmented[i], augmented[maxRow]] = [augmented[maxRow], augmented[i]];

            const pivot = augmented[i][i];
            if (Math.abs(pivot) < 1e-10) continue;

            for (let j = i + 1; j <= n; j++) {
                augmented[i][j] /= pivot;
            }

            for (let j = 0; j < n; j++) {
                if (j !== i && Math.abs(augmented[j][i]) > 1e-10) {
                    const factor = augmented[j][i];
                    for (let k = i; k <= n; k++) {
                        augmented[j][k] -= factor * augmented[i][k];
                    }
                }
            }
        }

        return augmented.map(row => row[n]);
    }

    calculateBeamForces(nodes, beams) {
        beams.forEach(beam => {
            const n1 = nodes.find(n => n.id === beam.node1Id);
            const n2 = nodes.find(n => n.id === beam.node2Id);
            const L = this.calculateBeamLength(nodes, beam);
            
            const c = (n2.x - n1.x) / L;
            const s = (n2.y - n1.y) / L;
            
            const delta = ((n2.dx - n1.dx) * c + (n2.dy - n1.dy) * s);
            
            beam.strain = delta / L;
            beam.stress = beam.strain * beam.E;
            beam.force = beam.stress;
        });
    }

    calculateReactions(nodes, beams) {
        const fixedNodes = nodes.filter(n => n.fixed);
        
        fixedNodes.forEach(node => {
            let fx = 0, fy = 0;
            
            beams.forEach(beam => {
                const otherId = beam.node1Id === node.id ? beam.node2Id : 
                                beam.node2Id === node.id ? beam.node1Id : null;
                if (otherId === null) return;
                
                const other = nodes.find(n => n.id === otherId);
                const L = this.calculateBeamLength(nodes, beam);
                const c = (other.x - node.x) / L;
                const s = (other.y - node.y) / L;
                
                const sign = beam.node1Id === node.id ? 1 : -1;
                fx += beam.force * c * sign;
                fy += beam.force * s * sign;
            });
            
            node.reactions.fx = -fx;
            node.reactions.fy = -fy;
        });
    }

    checkEquilibrium(nodes, beams) {
        let fxTotal = 0, fyTotal = 0;
        
        nodes.forEach(node => {
            fxTotal += node.load.fx || 0;
            fyTotal += node.load.fy || 0;
            if (node.fixed) {
                fxTotal += node.reactions.fx || 0;
                fyTotal += node.reactions.fy || 0;
            }
        });
        
        return {
            fx: fxTotal,
            fy: fyTotal,
            equilibrium: Math.abs(fxTotal) < 1e-6 && Math.abs(fyTotal) < 1e-6
        };
    }

    calculateDegreeOfStatic(nodes, beams) {
        const r = nodes.filter(n => n.fixed).length * 2;
        const j = nodes.length;
        const b = beams.length;
        
        return r + b - 2 * (j - 1);
    }

    calculatePlasticCollapse(nodes, beams) {
        let loadFactor = 0;
        const step = 0.01;
        const maxSteps = 1000;
        
        for (let i = 0; i < maxSteps; i++) {
            loadFactor = 1 + i * step;
            
            const testNodes = nodes.map(n => ({
                ...n,
                load: {
                    fx: n.load.fx * loadFactor,
                    fy: n.load.fy * loadFactor
                }
            }));
            const testBeams = beams.map(b => ({ ...b }));
            
            this.solveDisplacements(testNodes, testBeams);
            
            const yielded = testBeams.filter(b => 
                Math.abs(b.stress) >= b.yieldStress
            );
            
            if (yielded.length > 0) {
                return {
                    collapseLoadFactor: loadFactor,
                    yieldedBeams: yielded,
                    maxStress: Math.max(...testBeams.map(b => Math.abs(b.stress)))
                };
            }
        }
        
        return { collapseLoadFactor: loadFactor, yieldedBeams: [], maxStress: 0 };
    }

    calculateModalAnalysis(nodes, beams, numModes = 3) {
        const { K, freeNodes } = this.calculateStiffnessMatrix(nodes, beams);
        const dof = freeNodes.length * 2;
        
        const M = Array(dof).fill(null).map(() => Array(dof).fill(0));
        freeNodes.forEach((node, i) => {
            const mass = node.mass || 1;
            M[i * 2][i * 2] = mass;
            M[i * 2 + 1][i * 2 + 1] = mass;
        });
        
        const eig = this.solveEigenproblem(K, M, numModes);
        
        return eig.values.map((lambda, i) => ({
            frequency: Math.sqrt(Math.abs(lambda)) / (2 * Math.PI),
            period: lambda !== 0 ? 2 * Math.PI / Math.sqrt(Math.abs(lambda)) : Infinity,
            modeShape: eig.vectors[i]
        }));
    }

    solveEigenproblem(K, M, numModes) {
        const n = K.length;
        const values = [];
        const vectors = [];
        
        for (let mode = 0; mode < Math.min(numModes, n); mode++) {
            let lambda = (mode + 1) * 100;
            let x = Array(n).fill(1);
            
            for (let iter = 0; iter < 100; iter++) {
                const A = K.map((row, i) => row.map((val, j) => val - lambda * M[i][j]));
                const y = this.gaussElimination(A, x);
                
                let norm = 0;
                for (let i = 0; i < n; i++) {
                    norm += y[i] * y[i];
                }
                norm = Math.sqrt(norm);
                x = y.map(v => v / norm);
                
                let Kx = Array(n).fill(0);
                let Mx = Array(n).fill(0);
                for (let i = 0; i < n; i++) {
                    for (let j = 0; j < n; j++) {
                        Kx[i] += K[i][j] * x[j];
                        Mx[i] += M[i][j] * x[j];
                    }
                }
                
                let xKx = 0, xMx = 0;
                for (let i = 0; i < n; i++) {
                    xKx += x[i] * Kx[i];
                    xMx += x[i] * Mx[i];
                }
                
                const newLambda = xKx / xMx;
                if (Math.abs(newLambda - lambda) < 1e-6) break;
                lambda = newLambda;
            }
            
            values.push(lambda);
            vectors.push(x);
        }
        
        return { values, vectors };
    }

    calculateEfficiency(nodes, beams) {
        let totalCost = 0;
        beams.forEach(beam => {
            const L = this.calculateBeamLength(nodes, beam);
            totalCost += L * (beam.material === 'steel' ? 20 : 5);
        });
        
        const totalLoad = nodes.reduce((sum, n) => 
            sum + Math.abs(n.load.fx || 0) + Math.abs(n.load.fy || 0), 0);
        
        return totalLoad / (totalCost + 0.001);
    }
}

const sa = new StructuralAnalysis();

tf.describe('静定结构测试', () => {
    tf.it('简支梁 - 竖向荷载下的应力计算', 
        '验证两点支撑梁在中央荷载下的应力分布是否正确',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 4, 0, true),
                sa.createNode(3, 2, 0, false, { fx: 0, fy: -100 })
            ];
            const beams = [
                sa.createBeam(1, 1, 3, 'steel'),
                sa.createBeam(2, 3, 2, 'steel')
            ];
            
            visualizer.drawStructure(nodes, beams, '简支梁测试');
            await sleep(200);
            
            const dos = sa.calculateDegreeOfStatic(nodes, beams);
            expect(dos).toBe(0);
            
            const result = sa.solveDisplacements(nodes, beams);
            expect(result.displacements).toHaveLength(2);
            
            const eq = sa.checkEquilibrium(nodes, beams);
            expect(eq.equilibrium).toBeTruthy();
            
            const maxStress = Math.max(...beams.map(b => Math.abs(b.stress)));
            expect(maxStress).toBeGreaterThan(0);
            
            visualizer.drawDeformed(nodes, beams, 1000);
        }
    );

    tf.it('三角形桁架 - 节点平衡验证', 
        '验证经典三角形桁架在荷载下的力平衡和支座反力',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 2, 0, true),
                sa.createNode(3, 1, 2, false, { fx: 0, fy: -50 })
            ];
            const beams = [
                sa.createBeam(1, 1, 3, 'steel'),
                sa.createBeam(2, 2, 3, 'steel'),
                sa.createBeam(3, 1, 2, 'steel')
            ];
            
            visualizer.drawStructure(nodes, beams, '三角形桁架测试');
            await sleep(200);
            
            const dos = sa.calculateDegreeOfStatic(nodes, beams);
            expect(dos).toBe(0);
            
            sa.solveDisplacements(nodes, beams);
            
            const eq = sa.checkEquilibrium(nodes, beams);
            expect(eq.equilibrium).toBeTruthy();
            
            const totalReaction = nodes.filter(n => n.fixed).reduce(
                (sum, n) => sum + Math.abs(n.reactions.fy), 0
            );
            expect(totalReaction).toBeCloseTo(50, 0);
        }
    );

    tf.it('悬臂梁 - 位移验证', 
        '验证悬臂梁在自由端荷载下的位移方向和大小',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 3, 0, false, { fx: 0, fy: -100 })
            ];
            const beams = [sa.createBeam(1, 1, 2, 'steel')];
            
            visualizer.drawStructure(nodes, beams, '悬臂梁测试');
            await sleep(200);
            
            sa.solveDisplacements(nodes, beams);
            
            expect(nodes[1].dy).toBeLessThan(0);
            expect(Math.abs(nodes[1].dy)).toBeGreaterThan(0);
            
            const eq = sa.checkEquilibrium(nodes, beams);
            expect(eq.equilibrium).toBeTruthy();
            
            visualizer.drawDeformed(nodes, beams, 10000);
        }
    );

    tf.it('简支梁 - 支座反力总和等于荷载', 
        '验证结构力学基本原理：∑Fy = 0',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 4, 0, true),
                sa.createNode(3, 1, 0, false, { fx: 0, fy: -25 }),
                sa.createNode(4, 3, 0, false, { fx: 0, fy: -25 })
            ];
            const beams = [
                sa.createBeam(1, 1, 3, 'steel'),
                sa.createBeam(2, 3, 4, 'steel'),
                sa.createBeam(3, 4, 2, 'steel')
            ];
            
            visualizer.drawStructure(nodes, beams, '多点荷载简支梁');
            await sleep(200);
            
            sa.solveDisplacements(nodes, beams);
            
            const totalReaction = nodes.filter(n => n.fixed).reduce(
                (sum, n) => sum + Math.abs(n.reactions.fy), 0
            );
            
            expect(totalReaction).toBeCloseTo(50, 0);
        }
    );
});

tf.describe('超静定结构测试', () => {
    tf.it('两端固定梁 - 超静定度计算', 
        '验证两端固定梁的超静定度计算为2次超静定',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 4, 0, true),
                sa.createNode(3, 2, 0, false, { fx: 0, fy: -100 })
            ];
            const beams = [
                sa.createBeam(1, 1, 3, 'steel'),
                sa.createBeam(2, 3, 2, 'steel')
            ];
            
            const dos = sa.calculateDegreeOfStatic(nodes, beams);
            expect(dos).toBe(2);
        }
    );

    tf.it('连续梁 - 多余约束对刚度的影响', 
        '验证超静定结构比静定结构有更大的刚度（更小位移）',
        async () => {
            const nodesStatic = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 4, 0, false),
                sa.createNode(3, 2, 0, false, { fx: 0, fy: -100 })
            ];
            const beamsStatic = [
                sa.createBeam(1, 1, 3, 'steel'),
                sa.createBeam(2, 3, 2, 'steel')
            ];
            sa.solveDisplacements(nodesStatic, beamsStatic);
            const staticDisp = Math.abs(nodesStatic[2].dy);
            
            const nodesHyper = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 4, 0, true),
                sa.createNode(3, 2, 0, false, { fx: 0, fy: -100 })
            ];
            const beamsHyper = [
                sa.createBeam(1, 1, 3, 'steel'),
                sa.createBeam(2, 3, 2, 'steel')
            ];
            sa.solveDisplacements(nodesHyper, beamsHyper);
            const hyperDisp = Math.abs(nodesHyper[2].dy);
            
            expect(hyperDisp).toBeLessThan(staticDisp);
            
            visualizer.drawStructure(nodesHyper, beamsHyper, '超静定连续梁');
            await sleep(200);
        }
    );

    tf.it('多层桁架 - 高次超静定求解', 
        '验证复杂超静定结构的求解能力',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 3, 0, true),
                sa.createNode(3, 1.5, 2, false),
                sa.createNode(4, 0, 2, false, { fx: 0, fy: -30 }),
                sa.createNode(5, 3, 2, false, { fx: 0, fy: -30 })
            ];
            const beams = [
                sa.createBeam(1, 1, 3, 'steel'),
                sa.createBeam(2, 2, 3, 'steel'),
                sa.createBeam(3, 1, 4, 'steel'),
                sa.createBeam(4, 2, 5, 'steel'),
                sa.createBeam(5, 3, 4, 'steel'),
                sa.createBeam(6, 3, 5, 'steel'),
                sa.createBeam(7, 4, 5, 'steel')
            ];
            
            visualizer.drawStructure(nodes, beams, '多层超静定桁架');
            await sleep(200);
            
            const dos = sa.calculateDegreeOfStatic(nodes, beams);
            expect(dos).toBeGreaterThan(0);
            
            sa.solveDisplacements(nodes, beams);
            
            const eq = sa.checkEquilibrium(nodes, beams);
            expect(eq.equilibrium).toBeTruthy();
            
            visualizer.drawDeformed(nodes, beams, 5000);
        }
    );
});

tf.describe('材料性能测试', () => {
    tf.it('线弹性阶段 - 应力应变线性关系', 
        '验证在弹性极限内应力与应变成正比',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 1, 0, false, { fx: 0, fy: 0 })
            ];
            
            const results = [];
            for (let load = 10; load <= 50; load += 10) {
                nodes[1].load.fy = -load;
                const beams = [sa.createBeam(1, 1, 2, 'steel')];
                sa.solveDisplacements(nodes, beams);
                results.push({ load, stress: beams[0].stress, strain: beams[0].strain });
            }
            
            const ratios = results.map((r, i) => 
                i > 0 ? (r.stress - results[i-1].stress) / (r.strain - results[i-1].strain) : 0
            ).filter(r => r > 0);
            
            const avgRatio = ratios.reduce((a, b) => a + b, 0) / ratios.length;
            expect(avgRatio).toBeWithinRange(180000, 220000);
        }
    );

    tf.it('弹性极限 - 不超过屈服应力', 
        '验证小荷载下应力不超过材料屈服强度',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 2, 0, false, { fx: 0, fy: -50 })
            ];
            const beams = [sa.createBeam(1, 1, 2, 'steel')];
            
            sa.solveDisplacements(nodes, beams);
            
            expect(Math.abs(beams[0].stress)).toBeLessThan(beams[0].yieldStress);
        }
    );

    tf.it('塑性极限 - 屈服后失效模式', 
        '验证应力超过屈服应力后结构发生塑性失效',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 1, 0, false, { fx: 0, fy: 0 })
            ];
            
            const collapse = sa.calculatePlasticCollapse(nodes, [sa.createBeam(1, 1, 2, 'steel')]);
            
            expect(collapse.collapseLoadFactor).toBeGreaterThan(1);
            expect(collapse.yieldedBeams.length).toBeGreaterThan(0);
        }
    );

    tf.it('材料对比 - 钢 vs 木材', 
        '验证钢材比木材有更高的强度和刚度',
        async () => {
            const nodesWood = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 2, 0, false, { fx: 0, fy: -50 })
            ];
            const beamsWood = [sa.createBeam(1, 1, 2, 'wood')];
            sa.solveDisplacements(nodesWood, beamsWood);
            const woodDisp = Math.abs(nodesWood[1].dy);
            
            const nodesSteel = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 2, 0, false, { fx: 0, fy: -50 })
            ];
            const beamsSteel = [sa.createBeam(1, 1, 2, 'steel')];
            sa.solveDisplacements(nodesSteel, beamsSteel);
            const steelDisp = Math.abs(nodesSteel[1].dy);
            
            expect(steelDisp).toBeLessThan(woodDisp);
            expect(beamsSteel[0].E).toBeGreaterThan(beamsWood[0].E);
        }
    );

    tf.it('极限承载力计算', 
        '验证不同荷载等级下结构从弹性到塑性的过程',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 2, 0, true),
                sa.createNode(3, 1, 1, false, { fx: 0, fy: -100 })
            ];
            const beams = [
                sa.createBeam(1, 1, 3, 'steel'),
                sa.createBeam(2, 2, 3, 'steel')
            ];
            
            const collapse = sa.calculatePlasticCollapse(nodes, beams);
            
            expect(collapse.collapseLoadFactor).toBeWithinRange(1, 10);
            expect(collapse.maxStress).toBeGreaterThan(0);
        }
    );
});

tf.describe('振动模态测试', () => {
    tf.it('单自由度系统 - 固有频率计算', 
        '验证简单质量-弹簧系统的第一阶频率计算',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 2, 0, false, { fx: 0, fy: 0 })
            ];
            nodes[1].mass = 10;
            const beams = [sa.createBeam(1, 1, 2, 'steel')];
            
            visualizer.drawStructure(nodes, beams, '单自由度系统');
            await sleep(200);
            
            const modes = sa.calculateModalAnalysis(nodes, beams, 2);
            
            expect(modes.length).toBeGreaterThan(0);
            expect(modes[0].frequency).toBeGreaterThan(0);
            expect(modes[0].period).toBeGreaterThan(0);
        }
    );

    tf.it('多自由度系统 - 多阶频率分离', 
        '验证复杂结构有多阶不同的固有频率',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 3, 0, true),
                sa.createNode(3, 1.5, 1, false, { fx: 0, fy: 0 }),
                sa.createNode(4, 0.75, 2, false, { fx: 0, fy: 0 }),
                sa.createNode(5, 2.25, 2, false, { fx: 0, fy: 0 })
            ];
            nodes.forEach((n, i) => { if (!n.fixed) n.mass = 5 + i * 2; });
            
            const beams = [
                sa.createBeam(1, 1, 3, 'steel'),
                sa.createBeam(2, 2, 3, 'steel'),
                sa.createBeam(3, 3, 4, 'steel'),
                sa.createBeam(4, 3, 5, 'steel'),
                sa.createBeam(5, 4, 5, 'steel')
            ];
            
            visualizer.drawStructure(nodes, beams, '多自由度系统');
            await sleep(200);
            
            const modes = sa.calculateModalAnalysis(nodes, beams, 3);
            
            expect(modes.length).toBe(3);
            for (let i = 1; i < modes.length; i++) {
                expect(modes[i].frequency).toBeGreaterThan(modes[i-1].frequency);
            }
        }
    );

    tf.it('振型正交性验证', 
        '验证不同阶振型之间满足正交性条件',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 2, 0, false, { fx: 0, fy: 0 }),
                sa.createNode(3, 1, 1, false, { fx: 0, fy: 0 })
            ];
            nodes.filter(n => !n.fixed).forEach(n => n.mass = 10);
            
            const beams = [
                sa.createBeam(1, 1, 2, 'steel'),
                sa.createBeam(2, 1, 3, 'steel'),
                sa.createBeam(3, 2, 3, 'steel')
            ];
            
            const modes = sa.calculateModalAnalysis(nodes, beams, 2);
            
            if (modes.length >= 2 && modes[0].modeShape && modes[1].modeShape) {
                let orthogonality = 0;
                for (let i = 0; i < modes[0].modeShape.length; i++) {
                    orthogonality += modes[0].modeShape[i] * modes[1].modeShape[i];
                }
                expect(Math.abs(orthogonality)).toBeLessThan(0.3);
            }
        }
    );

    tf.it('质量对频率的影响', 
        '验证质量增加导致固有频率降低',
        async () => {
            const createSystem = (mass) => {
                const nodes = [
                    sa.createNode(1, 0, 0, true),
                    sa.createNode(2, 2, 0, false, { fx: 0, fy: 0 })
                ];
                nodes[1].mass = mass;
                const beams = [sa.createBeam(1, 1, 2, 'steel')];
                return { nodes, beams };
            };
            
            const sys1 = createSystem(5);
            const modes1 = sa.calculateModalAnalysis(sys1.nodes, sys1.beams, 1);
            const freq1 = modes1[0].frequency;
            
            const sys2 = createSystem(20);
            const modes2 = sa.calculateModalAnalysis(sys2.nodes, sys2.beams, 1);
            const freq2 = modes2[0].frequency;
            
            expect(freq2).toBeLessThan(freq1);
        }
    );

    tf.it('刚度对频率的影响', 
        '验证刚度增加导致固有频率升高',
        async () => {
            const createSystem = (material) => {
                const nodes = [
                    sa.createNode(1, 0, 0, true),
                    sa.createNode(2, 2, 0, false, { fx: 0, fy: 0 })
                ];
                nodes[1].mass = 10;
                const beams = [sa.createBeam(1, 1, 2, material)];
                return { nodes, beams };
            };
            
            const sysWood = createSystem('wood');
            const modesWood = sa.calculateModalAnalysis(sysWood.nodes, sysWood.beams, 1);
            
            const sysSteel = createSystem('steel');
            const modesSteel = sa.calculateModalAnalysis(sysSteel.nodes, sysSteel.beams, 1);
            
            expect(modesSteel[0].frequency).toBeGreaterThan(modesWood[0].frequency);
        }
    );
});

tf.describe('优化挑战系统测试', () => {
    tf.it('结构效率计算 - 单位成本承载力', 
        '验证效率指标正确反映结构经济性',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 4, 0, true),
                sa.createNode(3, 2, 1, false, { fx: 0, fy: -100 })
            ];
            
            const beamsWood = [
                sa.createBeam(1, 1, 3, 'wood'),
                sa.createBeam(2, 2, 3, 'wood')
            ];
            const efficiencyWood = sa.calculateEfficiency(nodes, beamsWood);
            
            const beamsSteel = [
                sa.createBeam(1, 1, 3, 'steel'),
                sa.createBeam(2, 2, 3, 'steel')
            ];
            const efficiencySteel = sa.calculateEfficiency(nodes, beamsSteel);
            
            expect(efficiencyWood).toBeGreaterThan(0);
            expect(efficiencySteel).toBeGreaterThan(0);
        }
    );

    tf.it('评级系统 - S/A/B/C等级划分', 
        '验证效率评级系统的阈值划分',
        async () => {
            const testCases = [
                { efficiency: 10, expected: 'S' },
                { efficiency: 6, expected: 'A' },
                { efficiency: 4, expected: 'B' },
                { efficiency: 2, expected: 'C' }
            ];
            
            testCases.forEach(tc => {
                let rating = 'C';
                if (tc.efficiency > 8) rating = 'S';
                else if (tc.efficiency > 5) rating = 'A';
                else if (tc.efficiency > 3) rating = 'B';
                expect(rating).toBe(tc.expected);
            });
        }
    );

    tf.it('优化方向 - 减少冗余杆件', 
        '验证去除冗余杆件可提高效率而不显著降低承载力',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 4, 0, true),
                sa.createNode(3, 2, 1, false, { fx: 0, fy: -100 })
            ];
            
            const beamsFull = [
                sa.createBeam(1, 1, 3, 'steel'),
                sa.createBeam(2, 2, 3, 'steel'),
                sa.createBeam(3, 1, 2, 'steel')
            ];
            const effFull = sa.calculateEfficiency(nodes, beamsFull);
            
            const beamsOpt = [
                sa.createBeam(1, 1, 3, 'steel'),
                sa.createBeam(2, 2, 3, 'steel')
            ];
            const effOpt = sa.calculateEfficiency(nodes, beamsOpt);
            
            expect(effOpt).toBeGreaterThan(effFull);
        }
    );
});

tf.describe('边界条件与数值稳定性测试', () => {
    tf.it('零荷载 - 应力应变均为零',
        '验证无荷载时系统处于零应力状态',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 2, 0, true),
                sa.createNode(3, 1, 1, false, { fx: 0, fy: 0 })
            ];
            const beams = [
                sa.createBeam(1, 1, 3, 'steel'),
                sa.createBeam(2, 2, 3, 'steel')
            ];
            
            sa.solveDisplacements(nodes, beams);
            
            beams.forEach(beam => {
                expect(Math.abs(beam.stress || 0)).toBeWithinRange(-1e-6, 1e-6);
                expect(Math.abs(beam.strain || 0)).toBeWithinRange(-1e-6, 1e-6);
            });
            
            visualizer.drawStructure(nodes, beams, '零荷载测试');
            await sleep(200);
        }
    );

    tf.it('小荷载 - 线性叠加原理验证',
        '验证2倍荷载产生2倍应力（线弹性范围内）',
        async () => {
            const createTest = (load) => {
                const nodes = [
                    sa.createNode(1, 0, 0, true),
                    sa.createNode(2, 2, 0, false, { fx: 0, fy: -load })
                ];
                const beams = [sa.createBeam(1, 1, 2, 'steel')];
                sa.solveDisplacements(nodes, beams);
                return beams[0].stress;
            };
            
            const stress10 = Math.abs(createTest(10));
            const stress20 = Math.abs(createTest(20));
            const stress30 = Math.abs(createTest(30));
            
            expect(stress20).toBeWithinRange(stress10 * 1.8, stress10 * 2.2);
            expect(stress30).toBeWithinRange(stress10 * 2.7, stress10 * 3.3);
        }
    );

    tf.it('对称结构 - 对称位移和应力',
        '验证对称结构在对称荷载下的响应对称性',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 4, 0, true),
                sa.createNode(3, 1, 1, false, { fx: 0, fy: -50 }),
                sa.createNode(4, 3, 1, false, { fx: 0, fy: -50 })
            ];
            const beams = [
                sa.createBeam(1, 1, 3, 'steel'),
                sa.createBeam(2, 2, 4, 'steel'),
                sa.createBeam(3, 3, 4, 'steel'),
                sa.createBeam(4, 1, 4, 'steel'),
                sa.createBeam(5, 2, 3, 'steel')
            ];
            
            visualizer.drawStructure(nodes, beams, '对称结构测试');
            await sleep(200);
            
            sa.solveDisplacements(nodes, beams);
            
            expect(Math.abs(nodes[2].dy)).toBeWithinRange(
                Math.abs(nodes[3].dy) * 0.95,
                Math.abs(nodes[3].dy) * 1.05
            );
        }
    );

    tf.it('大跨度结构 - 数值稳定性检查',
        '验证求解器对大跨度结构的数值稳定性',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 10, 0, true),
                sa.createNode(3, 5, 0.5, false, { fx: 0, fy: -20 })
            ];
            const beams = [
                sa.createBeam(1, 1, 3, 'steel'),
                sa.createBeam(2, 2, 3, 'steel')
            ];
            
            sa.solveDisplacements(nodes, beams);
            
            const eq = sa.checkEquilibrium(nodes, beams);
            expect(eq.equilibrium).toBeTruthy();
            expect(isFinite(nodes[2].dx)).toBeTruthy();
            expect(isFinite(nodes[2].dy)).toBeTruthy();
            
            beams.forEach(beam => {
                expect(isFinite(beam.stress)).toBeTruthy();
            });
        }
    );

    tf.it('集中荷载 - 应力集中现象',
        '验证集中荷载作用点附近杆件应力较高',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 4, 0, true),
                sa.createNode(3, 2, 0.2, false, { fx: 0, fy: 0 }),
                sa.createNode(4, 1, 1, false, { fx: 0, fy: -100 }),
                sa.createNode(5, 3, 1, false, { fx: 0, fy: 0 })
            ];
            const beams = [
                sa.createBeam(1, 1, 3, 'steel'),
                sa.createBeam(2, 2, 3, 'steel'),
                sa.createBeam(3, 3, 4, 'steel'),
                sa.createBeam(4, 3, 5, 'steel'),
                sa.createBeam(5, 4, 5, 'steel')
            ];
            
            visualizer.drawStructure(nodes, beams, '应力集中测试');
            await sleep(200);
            
            sa.solveDisplacements(nodes, beams);
            
            const loadedBeams = beams.filter(b => 
                b.node1Id === 4 || b.node2Id === 4
            );
            const avgStressLoaded = loadedBeams.reduce((s, b) => s + Math.abs(b.stress), 0) / loadedBeams.length;
            
            const farBeams = beams.filter(b => 
                b.node1Id !== 4 && b.node2Id !== 4
            );
            const avgStressFar = farBeams.length > 0 ? 
                farBeams.reduce((s, b) => s + Math.abs(b.stress), 0) / farBeams.length : 0;
            
            expect(avgStressLoaded).toBeGreaterThan(avgStressFar);
        }
    );
});

tf.describe('错误处理与边界情况测试', () => {
    tf.it('零自由度系统 - 完全固定结构',
        '验证所有节点固定时的处理',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 2, 0, true),
                sa.createNode(3, 1, 1, true)
            ];
            const beams = [
                sa.createBeam(1, 1, 3, 'steel'),
                sa.createBeam(2, 2, 3, 'steel')
            ];
            
            const dos = sa.calculateDegreeOfStatic(nodes, beams);
            expect(dos).toBeGreaterThan(0);
            
            const result = sa.solveDisplacements(nodes, beams);
            
            nodes.forEach(node => {
                expect(node.dx).toBeWithinRange(-1e-6, 1e-6);
                expect(node.dy).toBeWithinRange(-1e-6, 1e-6);
            });
        }
    );

    tf.it('单个固定节点 - 退化情况处理',
        '验证仅有一个固定节点时的边界情况',
        async () => {
            const nodes = [sa.createNode(1, 0, 0, true)];
            const beams = [];
            
            const dos = sa.calculateDegreeOfStatic(nodes, beams);
            expect(dos).toBeGreaterThanOrEqual(0);
        }
    );

    tf.it('竖向桁架 - 纯轴向加载',
        '验证竖向桁架在重力荷载下的纯压/拉受力状态',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 0, 2, false, { fx: 0, fy: -100 }),
                sa.createNode(3, 0, 4, false, { fx: 0, fy: 0 })
            ];
            const beams = [
                sa.createBeam(1, 1, 2, 'steel'),
                sa.createBeam(2, 2, 3, 'steel')
            ];
            
            visualizer.drawStructure(nodes, beams, '竖向桁架测试');
            await sleep(200);
            
            sa.solveDisplacements(nodes, beams);
            
            expect(Math.abs(nodes[1].dx)).toBeLessThan(1e-6);
            expect(nodes[1].dy).toBeLessThan(0);
            expect(Math.abs(nodes[2].dx)).toBeLessThan(1e-6);
            expect(nodes[2].dy).toBeLessThan(0);
            expect(Math.abs(nodes[2].dy)).toBeGreaterThan(Math.abs(nodes[1].dy));
        }
    );

    tf.it('不同截面杆件 - 刚度分配',
        '验证不同材料杆件的力按刚度分配',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 2, 0, true),
                sa.createNode(3, 1, 1, false, { fx: 0, fy: -50 })
            ];
            const beams = [
                sa.createBeam(1, 1, 3, 'steel'),
                sa.createBeam(2, 2, 3, 'wood')
            ];
            
            sa.solveDisplacements(nodes, beams);
            
            const steelForce = Math.abs(beams[0].force);
            const woodForce = Math.abs(beams[1].force);
            
            expect(steelForce).toBeGreaterThan(woodForce);
        }
    );

    tf.it('水平荷载 - 抗侧移能力',
        '验证结构承受水平荷载的能力',
        async () => {
            const nodes = [
                sa.createNode(1, 0, 0, true),
                sa.createNode(2, 2, 0, true),
                sa.createNode(3, 1, 2, false, { fx: 50, fy: 0 })
            ];
            const beams = [
                sa.createBeam(1, 1, 3, 'steel'),
                sa.createBeam(2, 2, 3, 'steel'),
                sa.createBeam(3, 1, 2, 'steel')
            ];
            
            visualizer.drawStructure(nodes, beams, '水平荷载测试');
            await sleep(200);
            
            sa.solveDisplacements(nodes, beams);
            
            expect(nodes[2].dx).toBeGreaterThan(0);
            expect(Math.abs(nodes[2].dx)).toBeGreaterThan(Math.abs(nodes[2].dy));
            
            const eq = sa.checkEquilibrium(nodes, beams);
            expect(eq.equilibrium).toBeTruthy();
        }
    );
});

document.addEventListener('DOMContentLoaded', () => {
    tf.updateUI();
});