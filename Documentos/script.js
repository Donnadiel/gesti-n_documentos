// ============================================
// CONFIGURACIÓN - ENDPOINTS REALES DE N8N
// ============================================

// *** ESTOS SON LOS ENDPOINTS QUE USAS EN admin(1).html ***
const N8N_URLS = {
    listar: 'https://pecrpdemo.app.n8n.cloud/webhook/listar-documentos',
    eliminar: 'https://pecrpdemo.app.n8n.cloud/webhook/eliminar-documento',
    subir: 'https://pecrpdemo.app.n8n.cloud/webhook/subir-documento'  // Asumo que existe
};

// Credenciales quemadas
const CREDENTIALS = {
    username: 'Admin',
    password: '1234'
};

// Estado de la aplicación
let documents = [];
let filteredDocuments = [];
let isLoggedIn = false;
let currentPage = 1;
let itemsPerPage = 10;
let selectedDocuments = new Set();
let uploadQueue = [];
let isLoading = false;

// ============================================
// DOM REFERENCIAS
// ============================================
const loginScreen = document.getElementById('loginScreen');
const mainPanel = document.getElementById('mainPanel');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');
const logoutBtn = document.getElementById('logoutBtn');

const uploadArea = document.getElementById('uploadArea');
const uploadStatus = document.getElementById('uploadStatus');
const documentsList = document.getElementById('documentsList');
const paginationContainer = document.getElementById('paginationContainer');
const prevPage = document.getElementById('prevPage');
const nextPage = document.getElementById('nextPage');
const pageNumbers = document.getElementById('pageNumbers');
const paginationInfo = document.getElementById('paginationInfo');
const searchInput = document.getElementById('searchInput');
const searchBtn = document.getElementById('searchBtn');
const typeFilter = document.getElementById('typeFilter');
const sortFilter = document.getElementById('sortFilter');
const perPageFilter = document.getElementById('perPageFilter');
const bulkActions = document.getElementById('bulkActions');
const selectedCount = document.getElementById('selectedCount');
const bulkDeleteBtn = document.getElementById('bulkDeleteBtn');
const bulkSelectAll = document.getElementById('bulkSelectAll');
const bulkDeselectAll = document.getElementById('bulkDeselectAll');


// Tabs
const tabButtons = document.querySelectorAll('.tab-btn');
const tabContents = {
    upload: document.getElementById('tabUpload'),
    manage: document.getElementById('tabManage')
};

// ============================================
// FUNCIONES DE LOGIN
// ============================================
function handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value.trim();

    if (username === CREDENTIALS.username && password === CREDENTIALS.password) {
        isLoggedIn = true;
        loginError.style.display = 'none';
        loginScreen.style.display = 'none';
        mainPanel.style.display = 'block';
        loadDocuments();
    } else {
        loginError.style.display = 'block';
        loginError.textContent = 'Credenciales incorrectas. Usuario: Admin / Contraseña: 1234';
    }
}

function handleLogout() {
    isLoggedIn = false;
    mainPanel.style.display = 'none';
    loginScreen.style.display = 'flex';
    document.getElementById('password').value = '';
    document.getElementById('username').value = '';
    loginError.style.display = 'none';
}

// ============================================
// TABS
// ============================================
tabButtons.forEach(button => {
    button.addEventListener('click', () => {
        tabButtons.forEach(btn => btn.classList.remove('active'));
        Object.values(tabContents).forEach(content => content.classList.remove('active'));

        button.classList.add('active');
        const tabId = button.dataset.tab;
        tabContents[tabId].classList.add('active');

        if (tabId === 'manage') {
            renderDocuments();
        }
    });
});

// ============================================
// FUNCIONES DE CONEXIÓN CON N8N (TUS ENDPOINTS REALES)
// ============================================

/**
 * Carga los documentos desde tu endpoint de n8n
 * Usa exactamente la misma URL que en admin(1).html
 */
async function loadDocumentsFromN8N() {
    try {
        isLoading = true;
        showStatus('info', 'Cargando documentos desde el servidor...');

        const response = await fetch(N8N_URLS.listar);

        if (!response.ok) {
            throw new Error(`Error HTTP: ${response.status}`);
        }

        const data = await response.json();

        // Transformar los datos al formato que usa la interfaz
        // Adaptado a la estructura que devuelve tu endpoint
        if (Array.isArray(data)) {
            documents = data.map(doc => ({
                document_id: doc.document_id || doc.id,
                name: doc.source_file || doc.file_name || doc.document_id || 'Sin nombre',
                curso: doc.curso || '',
                size: doc.size || 0,
                type: doc.file_type || '',
                uploadDate: doc.fecha_subida || doc.upload_date || new Date().toISOString(),
                source_file: doc.source_file || '',
                // Mantener los campos originales para compatibilidad
                ...doc
            }));
        } else if (data.documents && Array.isArray(data.documents)) {
            // Si el endpoint devuelve { documents: [...] }
            documents = data.documents.map(doc => ({
                document_id: doc.document_id || doc.id,
                name: doc.source_file || doc.file_name || doc.document_id || 'Sin nombre',
                curso: doc.curso || '',
                size: doc.size || 0,
                type: doc.file_type || '',
                uploadDate: doc.fecha_subida || doc.upload_date || new Date().toISOString(),
                source_file: doc.source_file || '',
                ...doc
            }));
        } else {
            documents = [];
        }

        showStatus('success', `Se cargaron ${documents.length} documentos correctamente.`);
        renderDocuments();

        setTimeout(() => {
            showStatus('', '');
        }, 3000);

    } catch (error) {
        console.error('Error al cargar documentos:', error);
        showStatus('error', `Error al cargar documentos: ${error.message}`);

        // Si falla, cargar datos de ejemplo para demostración
        loadMockDocuments();
    } finally {
        isLoading = false;
    }
}

/**
 * Elimina un documento usando tu endpoint de n8n
 * Usa exactamente la misma URL y estructura que en admin(1).html
 */
async function deleteDocumentFromN8N(documentId) {
    try {
        showStatus('info', 'Eliminando documento...');

        const response = await fetch(N8N_URLS.eliminar, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                document_id: documentId
            })
        });

        if (!response.ok) {
            throw new Error(`Error HTTP: ${response.status}`);
        }

        const result = await response.json();

        showStatus('success', 'Documento eliminado correctamente.');

        // Recargar la lista
        await loadDocumentsFromN8N();

        setTimeout(() => {
            showStatus('', '');
        }, 3000);

        return result;

    } catch (error) {
        console.error('Error al eliminar documento:', error);
        showStatus('error', `Error al eliminar: ${error.message}`);
        throw error;
    }
}

/**
 * Sube un documento a tu endpoint de n8n
 * Adaptado a la estructura que espera tu backend
 */
async function uploadDocumentToN8N(file, onProgress, onSuccess, onError) {
    try {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('source_file', file.name);
        formData.append('curso', 'Educación Continua'); // Puedes hacerlo dinámico

        const xhr = new XMLHttpRequest();

        return new Promise((resolve, reject) => {
            // Usar el endpoint de subida
            const uploadUrl = N8N_URLS.subir || 'https://pecrpdemo.app.n8n.cloud/webhook/subir-documento';
            xhr.open('POST', uploadUrl);

            // Progreso
            xhr.upload.addEventListener('progress', (e) => {
                if (e.lengthComputable && onProgress) {
                    const percentComplete = Math.round((e.loaded / e.total) * 100);
                    onProgress(percentComplete);
                }
            });

            xhr.onload = () => {
                if (xhr.status >= 200 && xhr.status < 300) {
                    try {
                        const response = JSON.parse(xhr.responseText);
                        if (onSuccess) onSuccess(response);
                        resolve(response);
                    } catch (e) {
                        // Si no es JSON, pero la respuesta fue exitosa
                        if (onSuccess) onSuccess({ success: true, message: 'Documento subido' });
                        resolve({ success: true });
                    }
                } else {
                    const errorMsg = `Error HTTP ${xhr.status}: ${xhr.statusText}`;
                    if (onError) onError(errorMsg);
                    reject(new Error(errorMsg));
                }
            };

            xhr.onerror = () => {
                const errorMsg = 'Error de conexión con el servidor';
                if (onError) onError(errorMsg);
                reject(new Error(errorMsg));
            };

            xhr.send(formData);
        });

    } catch (error) {
        if (onError) onError(error.message);
        throw error;
    }
}

// ============================================
// GESTIÓN DE DOCUMENTOS (UI)
// ============================================
function renderDocuments() {
    applyFilters();

    if (filteredDocuments.length === 0) {
        documentsList.innerHTML = `
            <div class="empty-state">
                <p>No hay documentos cargados</p>
                <p class="empty-hint">Suba documentos para educar al chatbot</p>
            </div>
        `;
        paginationContainer.style.display = 'none';
        return;
    }

    const totalItems = filteredDocuments.length;
    const totalPages = Math.ceil(totalItems / itemsPerPage);

    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    const start = (currentPage - 1) * itemsPerPage;
    const end = Math.min(start + itemsPerPage, totalItems);
    const pageItems = filteredDocuments.slice(start, end);

    let html = '';
    pageItems.forEach((doc, index) => {
        const realIndex = documents.indexOf(doc);
        const ext = doc.name ? doc.name.split('.').pop().toUpperCase() : 'FILE';
        const size = doc.size ? (doc.size / 1024).toFixed(1) : '0';
        const date = doc.uploadDate ? new Date(doc.uploadDate).toLocaleDateString('es-CR', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        }) : 'Fecha no disponible';
        const isSelected = selectedDocuments.has(realIndex);
        const documentId = doc.document_id || doc.id || `doc_${index}`;
        const curso = doc.curso || '';

        html += `
            <div class="document-item ${isSelected ? 'selected' : ''}" data-index="${realIndex}">
                <div class="doc-select">
                    <input type="checkbox" ${isSelected ? 'checked' : ''} onchange="toggleSelectDocument(${realIndex})">
                </div>
                <div class="doc-info">
                    <div class="doc-icon">${ext}</div>
                    <div class="doc-details">
                        <span class="doc-name">${doc.name || 'Sin nombre'}</span>
                        ${curso ? `<span class="doc-curso">${curso}</span>` : ''}
                        <span class="doc-meta">${size} KB · ${date}</span>
                        <div class="doc-tags">
                            <span class="doc-tag">${ext}</span>
                            <span class="doc-tag">ID: ${documentId.substring(0, 8)}</span>
                        </div>
                    </div>
                </div>
                <div class="doc-actions">
                    <button class="btn btn-danger btn-sm" onclick="deleteDocument(${realIndex})">Eliminar</button>
                </div>
            </div>
        `;
    });

    documentsList.innerHTML = html;
    updatePagination(totalItems, totalPages);
    updateBulkActions();
}

function applyFilters() {
    let result = [...documents];

    const searchTerm = searchInput.value.toLowerCase().trim();
    if (searchTerm) {
        result = result.filter(doc =>
            (doc.name && doc.name.toLowerCase().includes(searchTerm)) ||
            (doc.curso && doc.curso.toLowerCase().includes(searchTerm)) ||
            (doc.document_id && doc.document_id.toLowerCase().includes(searchTerm))
        );
    }

    const typeFilterValue = typeFilter.value;
    if (typeFilterValue !== 'all') {
        result = result.filter(doc => {
            const ext = doc.name ? doc.name.split('.').pop().toLowerCase() : '';
            return ext === typeFilterValue;
        });
    }

    const sortValue = sortFilter.value;
    switch(sortValue) {
        case 'date-desc':
            result.sort((a, b) => new Date(b.uploadDate) - new Date(a.uploadDate));
            break;
        case 'date-asc':
            result.sort((a, b) => new Date(a.uploadDate) - new Date(b.uploadDate));
            break;
        case 'name-asc':
            result.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
            break;
        case 'name-desc':
            result.sort((a, b) => (b.name || '').localeCompare(a.name || ''));
            break;
    }

    filteredDocuments = result;
}

function updatePagination(totalItems, totalPages) {
    if (totalItems <= itemsPerPage) {
        paginationContainer.style.display = 'none';
        return;
    }

    paginationContainer.style.display = 'flex';

    const start = (currentPage - 1) * itemsPerPage + 1;
    const end = Math.min(currentPage * itemsPerPage, totalItems);
    paginationInfo.textContent = `Mostrando ${start}-${end} de ${totalItems} documentos`;

    prevPage.disabled = currentPage === 1;
    nextPage.disabled = currentPage === totalPages;

    let pagesHtml = '';
    const maxVisible = 5;
    let startPage = Math.max(1, currentPage - Math.floor(maxVisible / 2));
    let endPage = Math.min(totalPages, startPage + maxVisible - 1);

    if (endPage - startPage < maxVisible - 1) {
        startPage = Math.max(1, endPage - maxVisible + 1);
    }

    if (startPage > 1) {
        pagesHtml += `<button class="page-number" onclick="goToPage(1)">1</button>`;
        if (startPage > 2) {
            pagesHtml += `<span class="page-number disabled">...</span>`;
        }
    }

    for (let i = startPage; i <= endPage; i++) {
        pagesHtml += `<button class="page-number ${i === currentPage ? 'active' : ''}" onclick="goToPage(${i})">${i}</button>`;
    }

    if (endPage < totalPages) {
        if (endPage < totalPages - 1) {
            pagesHtml += `<span class="page-number disabled">...</span>`;
        }
        pagesHtml += `<button class="page-number" onclick="goToPage(${totalPages})">${totalPages}</button>`;
    }

    pageNumbers.innerHTML = pagesHtml;
}

function goToPage(page) {
    currentPage = page;
    renderDocuments();
}

// ============================================
// SELECCIÓN DE DOCUMENTOS
// ============================================
function toggleSelectDocument(index) {
    if (selectedDocuments.has(index)) {
        selectedDocuments.delete(index);
    } else {
        selectedDocuments.add(index);
    }
    renderDocuments();
}

function updateBulkActions() {
    const count = selectedDocuments.size;
    if (count > 0) {
        bulkActions.style.display = 'flex';
        selectedCount.textContent = `${count} documento${count !== 1 ? 's' : ''} seleccionado${count !== 1 ? 's' : ''}`;
    } else {
        bulkActions.style.display = 'none';
    }
}

bulkSelectAll.addEventListener('click', () => {
    filteredDocuments.forEach(doc => {
        const index = documents.indexOf(doc);
        selectedDocuments.add(index);
    });
    renderDocuments();
});

bulkDeselectAll.addEventListener('click', () => {
    selectedDocuments.clear();
    renderDocuments();
});

bulkDeleteBtn.addEventListener('click', async () => {
    const count = selectedDocuments.size;
    if (count === 0) return;

    if (!confirm(`¿Está seguro de eliminar ${count} documento${count !== 1 ? 's' : ''} seleccionado${count !== 1 ? 's' : ''}?`)) {
        return;
    }

    const indices = Array.from(selectedDocuments);
    let deleted = 0;
    let errors = 0;

    for (const index of indices) {
        const doc = documents[index];
        if (doc.document_id) {
            try {
                await deleteDocumentFromN8N(doc.document_id);
                deleted++;
            } catch (error) {
                errors++;
            }
        }
    }

    selectedDocuments.clear();
    await loadDocumentsFromN8N();

    if (errors === 0) {
        showStatus('success', `${deleted} documento${deleted !== 1 ? 's' : ''} eliminado${deleted !== 1 ? 's' : ''} correctamente.`);
    } else {
        showStatus('error', `${deleted} eliminados, ${errors} errores.`);
    }

    setTimeout(() => showStatus('', ''), 3000);
});

// ============================================
// FUNCIONES DE SUBIDA
// ============================================
async function handleUpload(files) {
    if (!files || files.length === 0) return;

    const validFiles = Array.from(files).filter(file => isValidFile(file));

    if (validFiles.length === 0) {
        showStatus('error', 'Ningún archivo válido. Use PDF, XLSX, XLS, DOCX, TXT o CSV.');
        return;
    }

    uploadQueue = validFiles.map(file => ({
        file,
        status: 'pending',
        progress: 0
    }));
    renderQueue();
    uploadQueueDiv.style.display = 'block';

    let uploaded = 0;
    let errors = 0;

    for (let i = 0; i < uploadQueue.length; i++) {
        const item = uploadQueue[i];
        item.status = 'uploading';
        renderQueue();

        try {
            await uploadDocumentToN8N(
                item.file,
                (percent) => {
                    item.progress = percent;
                    renderQueue();
                },
                (response) => {
                    item.status = 'success';
                    uploaded++;
                    renderQueue();
                },
                (errorMsg) => {
                    item.status = 'error';
                    item.error = errorMsg;
                    errors++;
                    renderQueue();
                }
            );
        } catch (error) {
            item.status = 'error';
            item.error = error.message;
            errors++;
            renderQueue();
        }
    }

    // Recargar la lista de documentos
    await loadDocumentsFromN8N();

    if (errors === 0) {
        showStatus('success', `${uploaded} documento${uploaded !== 1 ? 's' : ''} subido${uploaded !== 1 ? 's' : ''} correctamente.`);
    } else {
        showStatus('error', `${uploaded} subidos, ${errors} errores.`);
    }

    setTimeout(() => {
        uploadQueue = uploadQueue.filter(item => item.status === 'pending');
        if (uploadQueue.length === 0) {
            uploadQueueDiv.style.display = 'none';
        }
        renderQueue();
        showStatus('', '');
    }, 5000);
}

function renderQueue() {
    if (uploadQueue.length === 0) {
        queueList.innerHTML = '';
        return;
    }

    let html = '';
    uploadQueue.forEach((item) => {
        const statusText = {
            'pending': 'Esperando...',
            'uploading': `Subiendo... ${item.progress}%`,
            'success': 'Completado',
            'error': `Error: ${item.error || 'Falló'}`
        };

        const statusClass = {
            'pending': 'queue-pending',
            'uploading': 'queue-uploading',
            'success': 'queue-success',
            'error': 'queue-error'
        };

        html += `
            <div class="queue-item ${statusClass[item.status]}">
                <span class="queue-name">${item.file.name}</span>
                <span class="queue-status">${statusText[item.status]}</span>
                ${item.status === 'uploading' ? `<div class="queue-progress"><div class="queue-progress-fill" style="width:${item.progress}%"></div></div>` : ''}
            </div>
        `;
    });

    queueList.innerHTML = html;
}

function isValidFile(file) {
    const validExtensions = ['.pdf', '.xlsx', '.xls', '.docx', '.txt', '.csv'];
    const ext = '.' + file.name.split('.').pop().toLowerCase();
    const maxSize = 10 * 1024 * 1024; // 10MB
    return validExtensions.includes(ext) && file.size <= maxSize;
}

// ============================================
// ELIMINAR DOCUMENTO (Individual)
// ============================================
async function deleteDocument(index) {
    if (index < 0 || index >= documents.length) return;

    const doc = documents[index];
    const docName = doc.name || doc.source_file || doc.document_id || 'documento';

    if (!confirm(`¿Está seguro de eliminar "${docName}"?`)) {
        return;
    }

    try {
        await deleteDocumentFromN8N(doc.document_id);
        selectedDocuments.delete(index);
        await loadDocumentsFromN8N();
        showStatus('success', `"${docName}" eliminado correctamente.`);
        setTimeout(() => showStatus('', ''), 3000);
    } catch (error) {
        showStatus('error', `Error al eliminar "${docName}"`);
    }
}

// ============================================
// ESTADO DE SUBIDA
// ============================================
function showStatus(type, message) {
    uploadStatus.className = 'status-message';
    if (type === 'success') {
        uploadStatus.className += ' success';
        uploadStatus.textContent = message;
        uploadStatus.style.display = 'block';
    } else if (type === 'error') {
        uploadStatus.className += ' error';
        uploadStatus.textContent = message;
        uploadStatus.style.display = 'block';
    } else if (type === 'info') {
        uploadStatus.className += ' info';
        uploadStatus.textContent = message;
        uploadStatus.style.display = 'block';
    } else {
        uploadStatus.style.display = 'none';
    }
}

// ============================================
// CARGA INICIAL DE DOCUMENTOS
// ============================================
function loadDocuments() {
    // Primero intenta cargar desde n8n
    loadDocumentsFromN8N().catch(() => {
        // Si falla, carga datos de ejemplo
        loadMockDocuments();
    });
}

function loadMockDocuments() {
    const now = new Date();
    documents = [
        {
            document_id: 'doc_001',
            name: 'Programa_Educacion_Continua_2026.pdf',
            curso: 'Educación Continua',
            size: 245760,
            uploadDate: new Date(now - 86400000 * 5).toISOString(),
            source_file: 'Programa_Educacion_Continua_2026.pdf'
        },
        {
            document_id: 'doc_002',
            name: 'Horario_Cursos_Paraiso.xlsx',
            curso: 'Educación Continua',
            size: 184320,
            uploadDate: new Date(now - 86400000 * 3).toISOString(),
            source_file: 'Horario_Cursos_Paraiso.xlsx'
        },
        {
            document_id: 'doc_003',
            name: 'Guia_Estudiante_2026.docx',
            curso: 'Educación Continua',
            size: 95600,
            uploadDate: new Date(now - 86400000 * 2).toISOString(),
            source_file: 'Guia_Estudiante_2026.docx'
        },
        {
            document_id: 'doc_004',
            name: 'Calendario_Academico_2026.pdf',
            curso: 'Educación Continua',
            size: 312000,
            uploadDate: new Date(now - 86400000 * 1).toISOString(),
            source_file: 'Calendario_Academico_2026.pdf'
        }
    ];
    renderDocuments();
}

// ============================================
// EVENT LISTENERS
// ============================================
loginForm.addEventListener('submit', handleLogin);
logoutBtn.addEventListener('click', handleLogout);



searchBtn.addEventListener('click', () => {
    currentPage = 1;
    renderDocuments();
});

searchInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        currentPage = 1;
        renderDocuments();
    }
});

typeFilter.addEventListener('change', () => {
    currentPage = 1;
    renderDocuments();
});

sortFilter.addEventListener('change', () => {
    currentPage = 1;
    renderDocuments();
});

perPageFilter.addEventListener('change', () => {
    itemsPerPage = parseInt(perPageFilter.value);
    currentPage = 1;
    renderDocuments();
});

prevPage.addEventListener('click', () => {
    if (currentPage > 1) {
        currentPage--;
        renderDocuments();
    }
});

nextPage.addEventListener('click', () => {
    const totalPages = Math.ceil(filteredDocuments.length / itemsPerPage);
    if (currentPage < totalPages) {
        currentPage++;
        renderDocuments();
    }
});
