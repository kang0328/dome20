const API_BASE = '/api';

document.addEventListener('DOMContentLoaded', () => {
    loadPlants();
    setupModals();
    setupForms();
});

async function loadPlants() {
    try {
        const response = await fetch(`${API_BASE}/plants`);
        const plants = await response.json();
        renderPlants(plants);
    } catch (error) {
        console.error('加载植物列表失败:', error);
    }
}

function renderPlants(plants) {
    const container = document.getElementById('plantList');
    
    if (plants.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <h2>🌿 还没有添加植物</h2>
                <p>点击右上角按钮添加你的第一株植物吧！</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = plants.map(plant => createPlantCard(plant)).join('');
    
    container.querySelectorAll('.btn-water').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const plantId = e.target.dataset.plantId;
            const plantName = e.target.dataset.plantName;
            openLogModal(plantId, plantName, 'water');
        });
    });
    
    container.querySelectorAll('.btn-fertilize').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const plantId = e.target.dataset.plantId;
            const plantName = e.target.dataset.plantName;
            openLogModal(plantId, plantName, 'fertilize');
        });
    });
    
    container.querySelectorAll('.btn-history').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const plantId = e.target.dataset.plantId;
            const plantName = e.target.dataset.plantName;
            openHistoryModal(plantId, plantName);
        });
    });
    
    container.querySelectorAll('.btn-delete').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const plantId = e.target.dataset.plantId;
            deletePlant(plantId);
        });
    });
}

function createPlantCard(plant) {
    const hasRecord = plant.days_since_water !== null;
    const daysSinceWater = hasRecord ? `${plant.days_since_water} 天` : '尚未记录';
    const waterStatusClass = plant.needs_water ? 'warning' : 'ok';
    const waterStatusText = plant.needs_water ? (hasRecord ? '需要浇水 💧' : '请浇水 🌱') : '状态良好 ✓';
    const cardClass = plant.needs_water ? 'plant-card needs-water' : 'plant-card';
    
    return `
        <div class="${cardClass}">
            <div class="plant-header">
                <div>
                    <div class="plant-name">${escapeHtml(plant.name)}</div>
                    ${plant.species ? `<div class="plant-species">${escapeHtml(plant.species)}</div>` : ''}
                </div>
                <div class="water-status ${waterStatusClass}">
                    ${waterStatusText}
                </div>
            </div>
            
            <div class="water-info">
                <div class="info-row">
                    <span class="info-label">距上次浇水</span>
                    <span class="info-value">${daysSinceWater}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">浇水间隔</span>
                    <span class="info-value">每 ${plant.water_interval} 天</span>
                </div>
                <div class="info-row">
                    <span class="info-label">施肥间隔</span>
                    <span class="info-value">每 ${plant.fertilize_interval} 天</span>
                </div>
            </div>
            
            <div class="plant-actions">
                <button class="btn btn-water" data-plant-id="${plant.id}" data-plant-name="${escapeHtml(plant.name)}">💧 浇水</button>
                <button class="btn btn-fertilize" data-plant-id="${plant.id}" data-plant-name="${escapeHtml(plant.name)}">🌿 施肥</button>
            </div>
            
            <div class="secondary-actions">
                <button class="btn btn-history" data-plant-id="${plant.id}" data-plant-name="${escapeHtml(plant.name)}">📋 历史</button>
                <button class="btn btn-delete" data-plant-id="${plant.id}">🗑️ 删除</button>
            </div>
        </div>
    `;
}

function setupModals() {
    document.getElementById('addPlantBtn').addEventListener('click', () => {
        document.getElementById('plantModal').classList.add('show');
    });
    
    document.querySelectorAll('.close').forEach(closeBtn => {
        closeBtn.addEventListener('click', () => {
            document.querySelectorAll('.modal').forEach(modal => {
                modal.classList.remove('show');
            });
        });
    });
    
    window.addEventListener('click', (e) => {
        if (e.target.classList.contains('modal')) {
            e.target.classList.remove('show');
        }
    });
}

function setupForms() {
    document.getElementById('plantForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        await addPlant();
    });
    
    document.getElementById('logForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        await addLog();
    });
}

async function addPlant() {
    const plant = {
        name: document.getElementById('plantName').value,
        species: document.getElementById('plantSpecies').value,
        water_interval: parseInt(document.getElementById('waterInterval').value),
        fertilize_interval: parseInt(document.getElementById('fertilizeInterval').value)
    };
    
    try {
        const response = await fetch(`${API_BASE}/plants`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(plant)
        });
        
        if (response.ok) {
            document.getElementById('plantModal').classList.remove('show');
            document.getElementById('plantForm').reset();
            document.getElementById('waterInterval').value = 3;
            document.getElementById('fertilizeInterval').value = 30;
            loadPlants();
        }
    } catch (error) {
        console.error('添加植物失败:', error);
    }
}

function openLogModal(plantId, plantName, careType) {
    document.getElementById('logPlantId').value = plantId;
    document.getElementById('logCareType').value = careType;
    document.getElementById('logModalTitle').textContent = 
        careType === 'water' ? `记录浇水 - ${plantName}` : `记录施肥 - ${plantName}`;
    document.getElementById('logDate').value = new Date().toISOString().split('T')[0];
    document.getElementById('logNotes').value = '';
    document.getElementById('logModal').classList.add('show');
}

async function addLog() {
    const log = {
        plant_id: parseInt(document.getElementById('logPlantId').value),
        care_type: document.getElementById('logCareType').value,
        care_date: document.getElementById('logDate').value,
        notes: document.getElementById('logNotes').value
    };
    
    try {
        const response = await fetch(`${API_BASE}/logs`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(log)
        });
        
        if (response.ok) {
            document.getElementById('logModal').classList.remove('show');
            loadPlants();
        }
    } catch (error) {
        console.error('记录失败:', error);
    }
}

async function openHistoryModal(plantId, plantName) {
    document.getElementById('historyTitle').textContent = `养护历史 - ${plantName}`;
    
    try {
        const response = await fetch(`${API_BASE}/plants/${plantId}/logs`);
        const logs = await response.json();
        renderHistory(logs);
        document.getElementById('historyModal').classList.add('show');
    } catch (error) {
        console.error('加载历史记录失败:', error);
    }
}

function renderHistory(logs) {
    const container = document.getElementById('historyList');
    
    if (logs.length === 0) {
        container.innerHTML = '<p style="text-align: center; color: #888; padding: 40px;">暂无养护记录</p>';
        return;
    }
    
    container.innerHTML = logs.map(log => `
        <div class="history-item">
            <div class="history-icon ${log.care_type}">
                ${log.care_type === 'water' ? '💧' : '🌿'}
            </div>
            <div class="history-details">
                <div class="history-type">${log.care_type === 'water' ? '浇水' : '施肥'}</div>
                <div class="history-date">${log.care_date}</div>
                ${log.notes ? `<div class="history-notes">${escapeHtml(log.notes)}</div>` : ''}
            </div>
        </div>
    `).join('');
}

async function deletePlant(plantId) {
    if (!confirm('确定要删除这株植物吗？相关的养护记录也会被删除。')) {
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/plants/${plantId}`, {
            method: 'DELETE'
        });
        
        if (response.ok) {
            loadPlants();
        }
    } catch (error) {
        console.error('删除失败:', error);
    }
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
