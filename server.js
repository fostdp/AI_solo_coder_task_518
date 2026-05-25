const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

const DATA_FILE = path.join(__dirname, 'designs.json');

function readDesigns() {
    try {
        if (fs.existsSync(DATA_FILE)) {
            const data = fs.readFileSync(DATA_FILE, 'utf8');
            return JSON.parse(data);
        }
    } catch (error) {
        console.error('读取设计文件错误:', error);
    }
    return [];
}

function writeDesigns(designs) {
    try {
        fs.writeFileSync(DATA_FILE, JSON.stringify(designs, null, 2));
        return true;
    } catch (error) {
        console.error('写入设计文件错误:', error);
        return false;
    }
}

app.get('/api/designs', (req, res) => {
    const designs = readDesigns();
    res.json(designs);
});

app.post('/api/designs', (req, res) => {
    const design = req.body;
    
    if (!design.name || !design.nodes || !design.beams) {
        return res.status(400).json({ error: '设计数据不完整' });
    }
    
    const designs = readDesigns();
    design.id = Date.now();
    designs.push(design);
    
    if (writeDesigns(designs)) {
        res.json({ success: true, id: design.id });
    } else {
        res.status(500).json({ error: '保存失败' });
    }
});

app.delete('/api/designs/:id', (req, res) => {
    const id = parseInt(req.params.id);
    let designs = readDesigns();
    const initialLength = designs.length;
    designs = designs.filter(d => d.id !== id);
    
    if (designs.length < initialLength) {
        writeDesigns(designs);
        res.json({ success: true });
    } else {
        res.status(404).json({ error: '设计不存在' });
    }
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
    console.log(`🏗️ 建筑结构承重模拟服务器运行在 http://localhost:${PORT}`);
    console.log(`📁 设计数据保存在: ${DATA_FILE}`);
});