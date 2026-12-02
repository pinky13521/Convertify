document.addEventListener('DOMContentLoaded', () => {
    // Elements
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('file-input');
    const conversionOptions = document.getElementById('conversion-options');
    const progressSection = document.getElementById('progress-section');
    const resultSection = document.getElementById('result-section');
    const errorSection = document.getElementById('error-section');
    const errorMessage = document.getElementById('error-message');
    const btnErrorBack = document.getElementById('btn-error-back');
    
    const fileInfo = document.getElementById('file-info');
    const formatGrid = document.getElementById('format-grid');
    const btnConvert = document.getElementById('btn-convert');
    const btnDownload = document.getElementById('btn-download');
    const btnShare = document.getElementById('btn-share');
    const btnRestart = document.getElementById('btn-restart');
    
    const progressBar = document.getElementById('progress-bar');
    const progressText = document.getElementById('progress-text');
    const resultInfo = document.getElementById('result-info');
    const resultPreview = document.getElementById('result-preview');
    const btnBrowse = document.getElementById('btn-browse');

    const compressionSettings = document.getElementById('compression-settings');
    const qualitySlider = document.getElementById('quality-slider');
    const qualityValue = document.getElementById('quality-value');
    const imageEditSettings = document.getElementById('image-edit-settings');
    const imageResizeSelect = document.getElementById('image-resize-select');
    const imageCustomWidth = document.getElementById('image-custom-width');
    const imageRotationValue = document.getElementById('image-rotation-value');
    const btnRotateLeft = document.getElementById('btn-rotate-left');
    const btnRotateRight = document.getElementById('btn-rotate-right');
    const btnRotateReset = document.getElementById('btn-rotate-reset');
    const pdfPagesSettings = document.getElementById('pdf-pages-settings');
    const pdfPagesInput = document.getElementById('pdf-pages-input');
    const pdfPageCount = document.getElementById('pdf-page-count');
    const toastContainer = document.getElementById('toast-container');
    const btnInstallPwa = document.getElementById('btn-install-pwa');

    // History elements
    const btnHistoryToggle = document.getElementById('btn-history-toggle');
    const historyBadge = document.getElementById('history-badge');
    const historyDrawerOverlay = document.getElementById('history-drawer-overlay');
    const btnCloseDrawer = document.getElementById('btn-close-drawer');
    const btnClearHistory = document.getElementById('btn-clear-history');
    const historyList = document.getElementById('history-list');

    // Setup PDF.js worker
    if (window.pdfjsLib) {
        try {
            pdfjsLib.GlobalWorkerOptions.workerSrc = 'libs/pdf.worker.min.js';
        } catch (err) {
            console.warn('PDF.js worker setup note:', err);
        }
    }

    btnBrowse.addEventListener('click', () => fileInput.click());

    if (qualitySlider) {
        qualitySlider.addEventListener('input', (e) => {
            qualityValue.textContent = e.target.value;
        });
    }

    // State
    let currentFiles = [];
    let currentPdfTotalPages = 0;
    let imageRotationDeg = 0;
    let deferredInstallPrompt = null;
    let cachedCzechFontBase64 = null;
    let targetFormat = null;
    let convertedBlob = null;
    let outputExtension = '';
    let outputFilename = '';
    let appendModeOnFileInput = false;
    let thumbObjectUrls = [];

    // Image edit controls (resize & rotate)
    if (imageResizeSelect) {
        imageResizeSelect.addEventListener('change', () => {
            if (imageCustomWidth) {
                if (imageResizeSelect.value === 'custom') {
                    imageCustomWidth.classList.remove('hidden');
                    imageCustomWidth.focus();
                } else {
                    imageCustomWidth.classList.add('hidden');
                }
            }
        });
    }

    function updateRotationUI() {
        if (imageRotationValue) {
            imageRotationValue.textContent = `${imageRotationDeg}°`;
        }
    }

    if (btnRotateLeft) {
        btnRotateLeft.addEventListener('click', () => {
            imageRotationDeg = (imageRotationDeg + 270) % 360;
            updateRotationUI();
        });
    }
    if (btnRotateRight) {
        btnRotateRight.addEventListener('click', () => {
            imageRotationDeg = (imageRotationDeg + 90) % 360;
            updateRotationUI();
        });
    }
    if (btnRotateReset) {
        btnRotateReset.addEventListener('click', () => {
            imageRotationDeg = 0;
            updateRotationUI();
        });
    }

    // PWA Install Prompt (100% local offline app)
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        if (btnInstallPwa) btnInstallPwa.classList.remove('hidden');
    });

    if (btnInstallPwa) {
        btnInstallPwa.addEventListener('click', async () => {
            if (!deferredInstallPrompt) return;
            deferredInstallPrompt.prompt();
            const choice = await deferredInstallPrompt.userChoice;
            if (choice && choice.outcome === 'accepted') {
                btnInstallPwa.classList.add('hidden');
            }
            deferredInstallPrompt = null;
        });
    }

    window.addEventListener('appinstalled', () => {
        if (btnInstallPwa) btnInstallPwa.classList.add('hidden');
        deferredInstallPrompt = null;
        showToast('Convertify bylo nainstalováno jako lokální aplikace!');
    });

    function showToast(message) {
        if (!toastContainer) return;
        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.textContent = message;
        toastContainer.appendChild(toast);
        requestAnimationFrame(() => toast.classList.add('toast-show'));
        setTimeout(() => {
            toast.classList.remove('toast-show');
            setTimeout(() => toast.remove(), 260);
        }, 3200);
    }

    function revokeThumbUrls() {
        thumbObjectUrls.forEach(url => URL.revokeObjectURL(url));
        thumbObjectUrls = [];
    }

    // File type detection
    function getNormalizedFileType(file) {
        const ext = file.name.split('.').pop().toLowerCase();
        if (file.type === 'application/pdf' || ext === 'pdf') return 'pdf';
        if (file.type.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'svg', 'heic', 'heif'].includes(ext)) return 'image';
        if (ext === 'docx' || file.type.includes('wordprocessingml')) return 'docx';
        if (['xlsx', 'xls'].includes(ext) || file.type.includes('spreadsheetml')) return 'xlsx';
        if (ext === 'csv' || file.type === 'text/csv') return 'csv';
        if (ext === 'json' || file.type === 'application/json') return 'json';
        if (['md', 'markdown'].includes(ext) || file.type === 'text/markdown') return 'markdown';
        if (['txt', 'text'].includes(ext) || file.type === 'text/plain') return 'text';
        return 'unknown';
    }

    // Supported conversions with 100% genuine client-side conversion
    const conversionFormats = {
        'pdf': ['Vybrat stránky', 'JPG', 'PNG', 'TXT'],
        'image': ['JPG', 'PNG', 'WEBP', 'PDF', 'Komprese JPG'],
        'docx': ['TXT', 'HTML'],
        'xlsx': ['CSV', 'JSON', 'HTML'],
        'csv': ['XLSX', 'JSON', 'HTML'],
        'json': ['XLSX', 'CSV'],
        'markdown': ['HTML', 'PDF', 'TXT'],
        'text': ['PDF', 'HTML'],
        'unknown': ['TXT', 'PDF']
    };

    const MERGE_TO_PDF = 'Sloučit do 1 PDF';
    const IMAGES_TO_SINGLE_PDF = 'Spojit do 1 PDF';
    const EXTRACT_PDF_PAGES = 'Vybrat stránky';

    // Event Listeners for Drag & Drop (on dropZone and conversionOptions)
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, preventDefaults, false);
        conversionOptions.addEventListener(eventName, preventDefaults, false);
    });

    function preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
    }

    ['dragenter', 'dragover'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => dropZone.classList.add('dragover'), false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => dropZone.classList.remove('dragover'), false);
    });

    dropZone.addEventListener('drop', (e) => {
        const files = e.dataTransfer.files;
        handleFiles(files, false);
    }, false);

    conversionOptions.addEventListener('drop', (e) => {
        const files = e.dataTransfer.files;
        if (files && files.length > 0) {
            handleFiles(files, true);
            showToast(`Přidáno ${files.length} ${files.length === 1 ? 'soubor' : files.length < 5 ? 'soubory' : 'souborů'}`);
        }
    }, false);

    fileInput.addEventListener('change', handleFileSelect, false);

    function handleFileSelect(e) {
        const files = e.target.files;
        const append = appendModeOnFileInput;
        appendModeOnFileInput = false;
        handleFiles(files, append);
        fileInput.value = '';
    }

    function handleFiles(files, append = false) {
        if (!files || files.length === 0) return;
        const incoming = Array.from(files);
        if (append && currentFiles.length > 0) {
            currentFiles = currentFiles.concat(incoming);
        } else {
            currentFiles = incoming;
        }
        showConversionOptions();
    }

    // Clipboard Paste (Ctrl+V / Cmd+V)
    document.addEventListener('paste', (e) => {
        const activeTag = document.activeElement ? document.activeElement.tagName : '';
        if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || (document.activeElement && document.activeElement.isContentEditable)) {
            return;
        }
        const clipboardData = e.clipboardData || window.clipboardData;
        if (!clipboardData) return;

        const pastedFiles = [];
        const items = clipboardData.items ? Array.from(clipboardData.items) : [];
        const now = new Date();
        const stamp = [
            now.getFullYear(),
            String(now.getMonth() + 1).padStart(2, '0'),
            String(now.getDate()).padStart(2, '0'),
            '-',
            String(now.getHours()).padStart(2, '0'),
            String(now.getMinutes()).padStart(2, '0'),
            String(now.getSeconds()).padStart(2, '0')
        ].join('');

        items.forEach((item, idx) => {
            if (item.kind === 'file') {
                const rawFile = item.getAsFile();
                if (!rawFile) return;
                const needsRename = !rawFile.name || /^image\.(png|jpe?g|webp|gif)$/i.test(rawFile.name) || rawFile.name === 'blob';
                if (needsRename) {
                    const mimeExt = (rawFile.type && rawFile.type.split('/')[1]) ? rawFile.type.split('/')[1].replace('jpeg', 'jpg') : 'png';
                    const suffix = items.length > 1 ? `-${idx + 1}` : '';
                    const renamed = new File([rawFile], `schranka-${stamp}${suffix}.${mimeExt}`, { type: rawFile.type || 'image/png' });
                    pastedFiles.push(renamed);
                } else {
                    pastedFiles.push(rawFile);
                }
            }
        });

        if (pastedFiles.length === 0) return;
        e.preventDefault();

        const isChoosingOptions = !conversionOptions.classList.contains('hidden');
        if (!isChoosingOptions) {
            resultSection.classList.add('hidden');
            if (errorSection) errorSection.classList.add('hidden');
            progressSection.classList.add('hidden');
        }
        handleFiles(pastedFiles, isChoosingOptions);
        const label = pastedFiles.length === 1
            ? `Vloženo ze schránky: ${pastedFiles[0].name}`
            : `Vloženo ${pastedFiles.length} souborů ze schránky`;
        showToast(label);
    });

    function formatBytes(bytes, decimals = 2) {
        if (!+bytes) return '0 Bytes';
        const k = 1024;
        const dm = decimals < 0 ? 0 : decimals;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
    }

    function getAvailableFormatsForFiles(files) {
        if (files.length === 1) {
            const type = getNormalizedFileType(files[0]);
            return (conversionFormats[type] || ['TXT', 'PDF']).map(f => ({
                id: f,
                label: f,
                featured: false
            }));
        }

        const types = files.map(getNormalizedFileType);
        const allImages = types.every(t => t === 'image');
        const allPdfs = types.every(t => t === 'pdf');
        const allPdfOrImage = types.every(t => t === 'pdf' || t === 'image');

        if (allImages) {
            return [
                { id: IMAGES_TO_SINGLE_PDF, label: IMAGES_TO_SINGLE_PDF, featured: true },
                { id: 'JPG', label: 'JPG (ZIP)', featured: false },
                { id: 'PNG', label: 'PNG (ZIP)', featured: false },
                { id: 'WEBP', label: 'WEBP (ZIP)', featured: false },
                { id: 'Komprese JPG', label: 'Komprese JPG (ZIP)', featured: false }
            ];
        }

        if (allPdfs) {
            return [
                { id: MERGE_TO_PDF, label: MERGE_TO_PDF, featured: true },
                { id: 'JPG', label: 'JPG (ZIP)', featured: false },
                { id: 'PNG', label: 'PNG (ZIP)', featured: false },
                { id: 'TXT', label: 'TXT (ZIP)', featured: false }
            ];
        }

        if (allPdfOrImage) {
            return [
                { id: MERGE_TO_PDF, label: MERGE_TO_PDF, featured: true },
                { id: 'JPG', label: 'JPG (ZIP)', featured: false },
                { id: 'PNG', label: 'PNG (ZIP)', featured: false }
            ];
        }

        // Same non-image/pdf type or mixed types: intersection of supported formats
        const uniqueTypes = [...new Set(types)];
        let common = conversionFormats[uniqueTypes[0]] || ['TXT', 'PDF'];
        for (let i = 1; i < uniqueTypes.length; i++) {
            const nextFormats = conversionFormats[uniqueTypes[i]] || ['TXT', 'PDF'];
            common = common.filter(f => nextFormats.includes(f));
        }
        common = common.filter(f => f !== EXTRACT_PDF_PAGES);
        return common.map(f => ({
            id: f,
            label: `${f} (ZIP)`,
            featured: false
        }));
    }

    function showConversionOptions() {
        if (currentFiles.length === 0) {
            resetToUpload();
            return;
        }

        dropZone.classList.add('hidden');
        if (errorSection) errorSection.classList.add('hidden');
        conversionOptions.classList.remove('hidden');
        conversionOptions.classList.add('fade-in');

        revokeThumbUrls();
        const totalSize = currentFiles.reduce((sum, f) => sum + f.size, 0);
        const countLabel = currentFiles.length === 1
            ? `1 soubor • ${formatBytes(totalSize)}`
            : `${currentFiles.length} ${currentFiles.length < 5 ? 'soubory' : 'souborů'} • ${formatBytes(totalSize)}`;

        fileInfo.innerHTML = '';

        // Header bar with count & add/clear actions
        const headerBar = document.createElement('div');
        headerBar.className = 'file-list-header';
        headerBar.innerHTML = `
            <span>${countLabel}</span>
            <div class="file-list-header-actions">
                <button type="button" class="btn-add-more" id="btn-add-more" title="Přidat další soubory">+ Přidat</button>
                <button type="button" class="btn-clear-files" id="btn-clear-files" title="Odstranit vše">Zrušit</button>
            </div>
        `;
        fileInfo.appendChild(headerBar);

        const listEl = document.createElement('div');
        listEl.className = 'file-list';

        currentFiles.forEach((file, index) => {
            const item = document.createElement('div');
            item.className = 'file-item';

            if (currentFiles.length > 1) {
                const badge = document.createElement('span');
                badge.className = 'file-order-badge';
                badge.textContent = String(index + 1);
                item.appendChild(badge);
            }

            if (getNormalizedFileType(file) === 'image') {
                const thumb = document.createElement('img');
                const thumbUrl = URL.createObjectURL(file);
                thumbObjectUrls.push(thumbUrl);
                thumb.src = thumbUrl;
                thumb.alt = '';
                thumb.className = 'file-thumb';
                item.appendChild(thumb);
            } else {
                const iconWrap = document.createElement('div');
                iconWrap.innerHTML = `
                    <svg style="width:22px;height:22px;color:var(--primary-color);flex-shrink:0;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path>
                        <polyline points="13 2 13 9 20 9"></polyline>
                    </svg>
                `;
                item.appendChild(iconWrap.firstElementChild);
            }

            const meta = document.createElement('div');
            meta.className = 'file-item-meta';
            const nameEl = document.createElement('div');
            nameEl.className = 'file-item-name';
            nameEl.textContent = file.name;
            nameEl.title = file.name;
            const sizeEl = document.createElement('div');
            sizeEl.className = 'file-item-size';
            sizeEl.textContent = formatBytes(file.size);
            meta.appendChild(nameEl);
            meta.appendChild(sizeEl);
            item.appendChild(meta);

            const actions = document.createElement('div');
            actions.className = 'file-item-actions';

            if (currentFiles.length > 1) {
                const btnUp = document.createElement('button');
                btnUp.type = 'button';
                btnUp.className = 'btn-icon-sm';
                btnUp.title = 'Posunout nahoru';
                btnUp.textContent = '↑';
                btnUp.disabled = index === 0;
                btnUp.addEventListener('click', () => {
                    if (index > 0) {
                        [currentFiles[index - 1], currentFiles[index]] = [currentFiles[index], currentFiles[index - 1]];
                        showConversionOptions();
                    }
                });

                const btnDown = document.createElement('button');
                btnDown.type = 'button';
                btnDown.className = 'btn-icon-sm';
                btnDown.title = 'Posunout dolů';
                btnDown.textContent = '↓';
                btnDown.disabled = index === currentFiles.length - 1;
                btnDown.addEventListener('click', () => {
                    if (index < currentFiles.length - 1) {
                        [currentFiles[index + 1], currentFiles[index]] = [currentFiles[index], currentFiles[index + 1]];
                        showConversionOptions();
                    }
                });

                actions.appendChild(btnUp);
                actions.appendChild(btnDown);
            }

            const btnDel = document.createElement('button');
            btnDel.type = 'button';
            btnDel.className = 'btn-icon-sm danger';
            btnDel.title = 'Odebrat soubor';
            btnDel.textContent = '×';
            btnDel.addEventListener('click', () => {
                currentFiles.splice(index, 1);
                showConversionOptions();
            });
            actions.appendChild(btnDel);

            item.appendChild(actions);
            listEl.appendChild(item);
        });

        fileInfo.appendChild(listEl);

        document.getElementById('btn-add-more').addEventListener('click', () => {
            appendModeOnFileInput = true;
            fileInput.click();
        });
        document.getElementById('btn-clear-files').addEventListener('click', resetToUpload);

        // Reset settings panels & generate target formats
        targetFormat = null;
        currentPdfTotalPages = 0;
        formatGrid.innerHTML = '';
        compressionSettings.classList.add('hidden');
        if (pdfPagesSettings) pdfPagesSettings.classList.add('hidden');
        if (imageEditSettings) imageEditSettings.classList.add('hidden');
        btnConvert.disabled = true;
        btnConvert.style.opacity = '0.5';

        const options = getAvailableFormatsForFiles(currentFiles);

        if (options.length === 0) {
            formatGrid.innerHTML = '<div style="grid-column:1/-1;color:var(--text-secondary);font-size:0.9rem;padding:0.5rem;">Vybrané typy souborů nemají společný cílový formát. Odeberte prosím nesouvisející soubory.</div>';
            return;
        }

        options.forEach(opt => {
            const div = document.createElement('div');
            div.className = 'format-option' + (opt.featured ? ' featured' : '');
            div.textContent = opt.label;
            div.onclick = () => selectFormat(div, opt.id);
            formatGrid.appendChild(div);
        });

        btnConvert.textContent = currentFiles.length > 1
            ? `Převést (${currentFiles.length} ${currentFiles.length < 5 ? 'soubory' : 'souborů'})`
            : 'Převést dokument';
    }

    async function loadPdfPageCount(file) {
        if (!pdfPageCount || !window.PDFLib) return;
        pdfPageCount.textContent = 'Načítám...';
        try {
            const bytes = await file.arrayBuffer();
            const pdfDoc = await window.PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
            currentPdfTotalPages = pdfDoc.getPageCount();
            pdfPageCount.textContent = `Celkem ${currentPdfTotalPages} ${currentPdfTotalPages === 1 ? 'strana' : currentPdfTotalPages < 5 ? 'strany' : 'stran'}`;
            if (pdfPagesInput && !pdfPagesInput.value) {
                pdfPagesInput.placeholder = currentPdfTotalPages > 1 ? `např. 1-${Math.min(3, currentPdfTotalPages)}` : '1';
            }
        } catch (err) {
            currentPdfTotalPages = 0;
            pdfPageCount.textContent = 'Nepodařilo se načíst počet stran';
        }
    }

    function selectFormat(element, format) {
        document.querySelectorAll('.format-option').forEach(el => el.classList.remove('selected'));
        element.classList.add('selected');
        targetFormat = format;
        btnConvert.disabled = false;
        btnConvert.style.opacity = '1';

        // Show quality slider for formats where quality compression makes sense
        if (['JPG', 'Komprese JPG', 'WEBP'].includes(format)) {
            compressionSettings.classList.remove('hidden');
            compressionSettings.classList.add('fade-in');
        } else {
            compressionSettings.classList.add('hidden');
            compressionSettings.classList.remove('fade-in');
        }

        // Show image resize & rotate controls whenever at least one image is being processed
        if (imageEditSettings) {
            const hasImages = currentFiles.some(f => getNormalizedFileType(f) === 'image');
            if (hasImages && ['JPG', 'PNG', 'WEBP', 'Komprese JPG', 'PDF', IMAGES_TO_SINGLE_PDF, MERGE_TO_PDF].includes(format)) {
                imageEditSettings.classList.remove('hidden');
                imageEditSettings.classList.add('fade-in');
            } else {
                imageEditSettings.classList.add('hidden');
                imageEditSettings.classList.remove('fade-in');
            }
        }

        // Show PDF page range input when extracting pages
        if (pdfPagesSettings) {
            if (format === EXTRACT_PDF_PAGES && currentFiles.length === 1) {
                pdfPagesSettings.classList.remove('hidden');
                pdfPagesSettings.classList.add('fade-in');
                if (pdfPagesInput) pdfPagesInput.value = '';
                loadPdfPageCount(currentFiles[0]);
            } else {
                pdfPagesSettings.classList.add('hidden');
                pdfPagesSettings.classList.remove('fade-in');
            }
        }

        if (format === MERGE_TO_PDF || format === IMAGES_TO_SINGLE_PDF) {
            btnConvert.textContent = `Vytvořit 1 PDF (${currentFiles.length} ${currentFiles.length < 5 ? 'soubory' : 'souborů'})`;
        } else if (format === EXTRACT_PDF_PAGES) {
            btnConvert.textContent = 'Vytáhnout vybrané stránky';
        } else if (currentFiles.length > 1) {
            btnConvert.textContent = `Převést vše do ZIP (${currentFiles.length})`;
        } else {
            btnConvert.textContent = 'Převést dokument';
        }
    }

    btnConvert.addEventListener('click', () => {
        if (!targetFormat || currentFiles.length === 0) return;
        startConversion();
    });

    function updateProgress(percent, label) {
        progressBar.style.width = `${percent}%`;
        progressText.textContent = `${label || Math.round(percent) + '%'}`;
    }

    function getBaseName(filename) {
        const dotIdx = filename.lastIndexOf('.');
        return dotIdx > 0 ? filename.substring(0, dotIdx) : filename;
    }

    async function convertSingleFile(file, format, quality) {
        const fileType = getNormalizedFileType(file);

        if (fileType === 'image') {
            if (['JPG', 'JPEG', 'Komprese JPG'].includes(format)) {
                return { blob: await convertImageToFormat(file, 'image/jpeg', quality), ext: 'jpg' };
            } else if (format === 'PNG') {
                return { blob: await convertImageToFormat(file, 'image/png'), ext: 'png' };
            } else if (format === 'WEBP') {
                return { blob: await convertImageToFormat(file, 'image/webp', quality), ext: 'webp' };
            } else if (format === 'PDF') {
                return { blob: await convertImagesToSinglePdf([file]), ext: 'pdf' };
            }
        } else if (fileType === 'pdf') {
            if (['JPG', 'JPEG'].includes(format)) {
                const res = await convertPdfToImages(file, 'image/jpeg', quality);
                return { blob: res.blob, ext: res.extension };
            } else if (format === 'PNG') {
                const res = await convertPdfToImages(file, 'image/png');
                return { blob: res.blob, ext: res.extension };
            } else if (format === 'TXT') {
                return { blob: await convertPdfToText(file), ext: 'txt' };
            } else if (format === EXTRACT_PDF_PAGES) {
                const spec = pdfPagesInput ? pdfPagesInput.value.trim() : '';
                return { blob: await extractPdfPages(file, spec), ext: 'pdf' };
            }
        } else if (fileType === 'markdown') {
            const text = await file.text();
            if (format === 'HTML') {
                return { blob: convertMarkdownToHtml(text, file.name), ext: 'html' };
            } else if (format === 'PDF') {
                return { blob: await convertTextToPdf(text, file.name), ext: 'pdf' };
            } else if (format === 'TXT') {
                return { blob: new Blob([text], { type: 'text/plain;charset=utf-8' }), ext: 'txt' };
            }
        } else if (fileType === 'text') {
            const text = await file.text();
            if (format === 'PDF') {
                return { blob: await convertTextToPdf(text, file.name), ext: 'pdf' };
            } else if (format === 'HTML') {
                return { blob: convertTextToHtml(text, file.name), ext: 'html' };
            }
        } else if (fileType === 'docx') {
            return { blob: await convertDocx(file, format), ext: format.toLowerCase() };
        } else if (['xlsx', 'csv', 'json'].includes(fileType)) {
            return await convertSpreadsheet(file, fileType, format);
        }

        throw new Error(`Převod formátu ${format} pro soubor ${file.name} není v prohlížeči podporován.`);
    }

    async function startConversion() {
        conversionOptions.classList.add('hidden');
        progressSection.classList.remove('hidden');
        progressSection.classList.add('fade-in');
        updateProgress(10, 'Připravuji převod...');

        try {
            const quality = parseInt(qualitySlider.value, 10) / 100;
            let resultBlob = null;
            let ext = '';
            let outName = '';

            if (targetFormat === IMAGES_TO_SINGLE_PDF) {
                updateProgress(25, `Spojuji ${currentFiles.length} obrázků do PDF...`);
                resultBlob = await convertImagesToSinglePdf(currentFiles, (done, total) => {
                    const pct = 20 + Math.round((done / total) * 70);
                    updateProgress(pct, `Přidávám obrázek ${done} z ${total}...`);
                });
                ext = 'pdf';
                outName = `spojene-obrazky-${currentFiles.length}.pdf`;
            } else if (targetFormat === MERGE_TO_PDF) {
                updateProgress(20, `Slučuji ${currentFiles.length} souborů do PDF...`);
                resultBlob = await mergePdfsAndImages(currentFiles, (done, total) => {
                    const pct = 20 + Math.round((done / total) * 70);
                    updateProgress(pct, `Zpracovávám soubor ${done} z ${total}...`);
                });
                ext = 'pdf';
                outName = `sloucene-dokumenty-${currentFiles.length}.pdf`;
            } else if (currentFiles.length === 1) {
                updateProgress(35, 'Zpracovávám soubor...');
                const file = currentFiles[0];
                const res = await convertSingleFile(file, targetFormat, quality);
                resultBlob = res.blob;
                ext = res.ext;
                const suffix = targetFormat === EXTRACT_PDF_PAGES ? '-vybrane-strany' : '-converted';
                outName = `${getBaseName(file.name)}${suffix}.${ext}`;
            } else {
                // Batch conversion into a single ZIP archive
                if (!window.JSZip) {
                    throw new Error('Knihovna JSZip se nenačetla.');
                }
                const zip = new JSZip();
                const usedNames = new Map();

                for (let i = 0; i < currentFiles.length; i++) {
                    const file = currentFiles[i];
                    const pct = 15 + Math.round((i / currentFiles.length) * 70);
                    updateProgress(pct, `Převádím soubor ${i + 1} z ${currentFiles.length}: ${file.name}`);

                    const res = await convertSingleFile(file, targetFormat, quality);
                    const base = getBaseName(file.name);
                    let entryName = `${base}.${res.ext}`;
                    if (usedNames.has(entryName.toLowerCase())) {
                        const count = usedNames.get(entryName.toLowerCase()) + 1;
                        usedNames.set(entryName.toLowerCase(), count);
                        entryName = `${base}-${count}.${res.ext}`;
                    } else {
                        usedNames.set(entryName.toLowerCase(), 1);
                    }
                    zip.file(entryName, res.blob);
                }

                updateProgress(90, 'Balím soubory do ZIP archivu...');
                resultBlob = await zip.generateAsync({ type: 'blob' });
                ext = 'zip';
                outName = `convertify-davka-${currentFiles.length}.zip`;
            }

            if (!resultBlob) {
                throw new Error(`Převod formátu ${targetFormat} není v prohlížeči podporován.`);
            }

            updateProgress(100, 'Dokončeno!');
            convertedBlob = resultBlob;
            outputExtension = ext;
            outputFilename = outName;
            setTimeout(showResult, 400);

        } catch (err) {
            console.error('Chyba při převodu:', err);
            showError(err.message || 'Nastala chyba při převodu souboru.');
        }
    }

    // Helper: decode HEIC/HEIF photos locally using heic2any
    async function decodeHeicIfNeeded(file) {
        const ext = file.name.split('.').pop().toLowerCase();
        if (['heic', 'heif'].includes(ext) || file.type === 'image/heic' || file.type === 'image/heif') {
            if (typeof window.heic2any !== 'function') {
                throw new Error('Knihovna heic2any se nenačetla.');
            }
            const converted = await window.heic2any({
                blob: file,
                toType: 'image/png',
                quality: 0.95
            });
            return Array.isArray(converted) ? converted[0] : converted;
        }
        return file;
    }

    // Helper: compute target dimensions from user resize setting
    function getResizedDimensions(srcW, srcH) {
        const mode = imageResizeSelect ? imageResizeSelect.value : 'original';
        if (mode === 'original') return { width: srcW, height: srcH };
        if (mode === 'scale-50') {
            return {
                width: Math.max(1, Math.round(srcW * 0.5)),
                height: Math.max(1, Math.round(srcH * 0.5))
            };
        }
        let maxW = 0;
        if (mode === 'max-1920') maxW = 1920;
        else if (mode === 'max-1280') maxW = 1280;
        else if (mode === 'max-800') maxW = 800;
        else if (mode === 'custom' && imageCustomWidth) {
            maxW = parseInt(imageCustomWidth.value, 10) || 0;
        }
        if (maxW > 0 && srcW > maxW) {
            const ratio = maxW / srcW;
            return {
                width: maxW,
                height: Math.max(1, Math.round(srcH * ratio))
            };
        }
        return { width: srcW, height: srcH };
    }

    // Helper: render any image (including HEIC & SVG) onto Canvas with optional resize & rotation
    async function renderImageToCanvas(file, fillWhiteBg = false) {
        const decodedBlob = await decodeHeicIfNeeded(file);
        const img = await loadImageElement(decodedBlob, file.name);

        let srcW = img.naturalWidth || img.width || 1024;
        let srcH = img.naturalHeight || img.height || 1024;
        const { width: drawW, height: drawH } = getResizedDimensions(srcW, srcH);

        const rot = ((imageRotationDeg % 360) + 360) % 360;
        const swapAxes = rot === 90 || rot === 270;
        const canvas = document.createElement('canvas');
        canvas.width = swapAxes ? drawH : drawW;
        canvas.height = swapAxes ? drawW : drawH;
        const ctx = canvas.getContext('2d');

        if (fillWhiteBg) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        ctx.save();
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((rot * Math.PI) / 180);
        ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();

        return canvas;
    }

    // Real image conversion using HTML5 Canvas (supports HEIC, SVG, resize, rotate)
    async function convertImageToFormat(file, mimeType, quality = 0.85) {
        const canvas = await renderImageToCanvas(file, mimeType === 'image/jpeg');
        return new Promise((resolve, reject) => {
            canvas.toBlob((blob) => {
                if (blob) resolve(blob);
                else reject(new Error('Chyba při kódování obrázku.'));
            }, mimeType, quality);
        });
    }

    // Real PDF rendering to high-resolution JPEG / PNG using PDF.js
    async function convertPdfToImages(file, mimeType = 'image/jpeg', quality = 0.92) {
        if (!window.pdfjsLib) {
            throw new Error('Knihovna PDF.js se nenačetla. Zkontrolujte připojení k internetu.');
        }
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        const numPages = pdf.numPages;

        if (numPages === 1 || !window.JSZip) {
            // Render single page
            const page = await pdf.getPage(1);
            const viewport = page.getViewport({ scale: 2.5 }); // High DPI for crisp posters
            const canvas = document.createElement('canvas');
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            const ctx = canvas.getContext('2d');

            if (mimeType === 'image/jpeg') {
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
            }

            await page.render({ canvasContext: ctx, viewport }).promise;

            const blob = await new Promise(resolve => canvas.toBlob(resolve, mimeType, quality));
            const ext = mimeType === 'image/png' ? 'png' : 'jpg';
            return { blob, extension: ext };
        } else {
            // Multi-page PDF bundled into ZIP
            const zip = new JSZip();
            const ext = mimeType === 'image/png' ? 'png' : 'jpg';

            for (let i = 1; i <= numPages; i++) {
                updateProgress(45 + Math.round((i / numPages) * 45), `Vykresluji stranu ${i} z ${numPages}...`);
                const page = await pdf.getPage(i);
                const viewport = page.getViewport({ scale: 2.0 });
                const canvas = document.createElement('canvas');
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                const ctx = canvas.getContext('2d');

                if (mimeType === 'image/jpeg') {
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                }

                await page.render({ canvasContext: ctx, viewport }).promise;
                const blob = await new Promise(resolve => canvas.toBlob(resolve, mimeType, quality));
                zip.file(`strana-${i}.${ext}`, blob);
            }

            const zipBlob = await zip.generateAsync({ type: 'blob' });
            return { blob: zipBlob, extension: 'zip' };
        }
    }

    // Helper: load File/Blob into an HTMLImageElement
    function loadImageElement(blob, labelName) {
        return new Promise((resolve, reject) => {
            const url = URL.createObjectURL(blob);
            const img = new Image();
            img.onload = () => {
                URL.revokeObjectURL(url);
                resolve(img);
            };
            img.onerror = () => {
                URL.revokeObjectURL(url);
                reject(new Error(`Nepodařilo se načíst obrázek: ${labelName || blob.name || ''}`));
            };
            img.src = url;
        });
    }

    // Helper: render any image File (PNG, JPG, WEBP, GIF, SVG, HEIC...) to a JPEG DataURL via Canvas
    async function imageFileToJpegData(file) {
        const canvas = await renderImageToCanvas(file, true);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
        return { dataUrl, width: canvas.width, height: canvas.height };
    }

    // Real Single or Multi-Image to 1 PDF using jsPDF
    async function convertImagesToSinglePdf(files, onProgress) {
        if (!window.jspdf || !window.jspdf.jsPDF) {
            throw new Error('Knihovna jsPDF se nenačetla.');
        }
        const { jsPDF } = window.jspdf;
        let doc = null;

        for (let i = 0; i < files.length; i++) {
            const { dataUrl, width, height } = await imageFileToJpegData(files[i]);
            const orientation = width > height ? 'l' : 'p';
            if (i === 0) {
                doc = new jsPDF({
                    orientation,
                    unit: 'px',
                    format: [width, height],
                    hotfixes: ['px_scaling']
                });
            } else {
                doc.addPage([width, height], orientation);
            }
            doc.addImage(dataUrl, 'JPEG', 0, 0, width, height);
            if (onProgress) onProgress(i + 1, files.length);
        }

        return doc.output('blob');
    }

    // Merge multiple PDFs (and optionally images) into 1 PDF using pdf-lib
    async function mergePdfsAndImages(files, onProgress) {
        if (!window.PDFLib) {
            throw new Error('Knihovna pdf-lib se nenačetla.');
        }
        const { PDFDocument } = window.PDFLib;
        const mergedPdf = await PDFDocument.create();

        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const type = getNormalizedFileType(file);

            if (type === 'pdf') {
                const bytes = await file.arrayBuffer();
                const srcPdf = await PDFDocument.load(bytes, { ignoreEncryption: true });
                const copiedPages = await mergedPdf.copyPages(srcPdf, srcPdf.getPageIndices());
                copiedPages.forEach(page => mergedPdf.addPage(page));
            } else if (type === 'image') {
                const { dataUrl, width, height } = await imageFileToJpegData(file);
                const jpgBytes = await fetch(dataUrl).then(r => r.arrayBuffer());
                const jpgImage = await mergedPdf.embedJpg(jpgBytes);
                const page = mergedPdf.addPage([width, height]);
                page.drawImage(jpgImage, { x: 0, y: 0, width, height });
            }

            if (onProgress) onProgress(i + 1, files.length);
        }

        const pdfBytes = await mergedPdf.save();
        return new Blob([pdfBytes], { type: 'application/pdf' });
    }

    // Parse human page range spec like "1-3, 5, 8-10" into 0-based indices
    function parsePageRanges(spec, totalPages) {
        if (!spec || !spec.trim()) {
            throw new Error('Zadejte prosím rozsah stránek (např. 1-3, 5).');
        }
        const parts = spec.split(',').map(s => s.trim()).filter(Boolean);
        const indices = [];

        for (const part of parts) {
            if (/^\d+$/.test(part)) {
                const pageNum = parseInt(part, 10);
                if (pageNum < 1 || pageNum > totalPages) {
                    throw new Error(`Strana ${pageNum} neexistuje (dokument má ${totalPages} stran).`);
                }
                indices.push(pageNum - 1);
            } else if (/^\d+\s*-\s*\d+$/.test(part)) {
                const [startStr, endStr] = part.split('-').map(s => s.trim());
                const start = parseInt(startStr, 10);
                const end = parseInt(endStr, 10);
                if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
                    throw new Error(`Rozsah ${start}-${end} je mimo počet stran dokumentu (1–${totalPages}).`);
                }
                if (start <= end) {
                    for (let p = start; p <= end; p++) indices.push(p - 1);
                } else {
                    for (let p = start; p >= end; p--) indices.push(p - 1);
                }
            } else {
                throw new Error(`Neplatný formát rozsahu: "${part}". Použijte např. 1-3, 5.`);
            }
        }

        if (indices.length === 0) {
            throw new Error('Nebyla vybrána žádná strana.');
        }
        return indices;
    }

    // Extract selected pages from a single PDF using pdf-lib
    async function extractPdfPages(file, pageSpec) {
        if (!window.PDFLib) {
            throw new Error('Knihovna pdf-lib se nenačetla.');
        }
        const { PDFDocument } = window.PDFLib;
        const bytes = await file.arrayBuffer();
        const srcPdf = await PDFDocument.load(bytes, { ignoreEncryption: true });
        const totalPages = srcPdf.getPageCount();
        const pageIndices = parsePageRanges(pageSpec, totalPages);

        const newPdf = await PDFDocument.create();
        const copiedPages = await newPdf.copyPages(srcPdf, pageIndices);
        copiedPages.forEach(page => newPdf.addPage(page));

        const pdfBytes = await newPdf.save();
        return new Blob([pdfBytes], { type: 'application/pdf' });
    }

    // Real PDF text extraction
    async function convertPdfToText(file) {
        if (!window.pdfjsLib) {
            throw new Error('Knihovna PDF.js se nenačetla.');
        }
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        let fullText = '';
        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            const pageText = textContent.items.map(item => item.str).join(' ');
            fullText += `--- Strana ${i} ---\n` + pageText + '\n\n';
        }
        return new Blob([fullText.trim()], { type: 'text/plain;charset=utf-8' });
    }

    // DOCX conversion using Mammoth
    async function convertDocx(file, targetFormat) {
        if (!window.mammoth) {
            throw new Error('Knihovna Mammoth se nenačetla.');
        }
        const arrayBuffer = await file.arrayBuffer();
        if (targetFormat === 'TXT') {
            const result = await mammoth.extractRawText({ arrayBuffer });
            return new Blob([result.value], { type: 'text/plain;charset=utf-8' });
        } else if (targetFormat === 'HTML') {
            const result = await mammoth.convertToHtml({ arrayBuffer });
            const html = `<!DOCTYPE html>
<html lang="cs">
<head>
    <meta charset="UTF-8">
    <title>${file.name}</title>
    <style>body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; padding: 2.5rem; max-width: 800px; margin: auto; color: #1e293b; }</style>
</head>
<body>${result.value}</body>
</html>`;
            return new Blob([html], { type: 'text/html;charset=utf-8' });
        }
        throw new Error(`Formát ${targetFormat} není pro DOCX podporován.`);
    }

    // Spreadsheets & Structured Data (XLSX <-> CSV <-> JSON <-> HTML) using SheetJS
    async function convertSpreadsheet(file, fileType, targetFormat) {
        if (!window.XLSX) {
            throw new Error('Knihovna SheetJS se nenačetla.');
        }

        let workbook;
        if (fileType === 'json') {
            const rawText = await file.text();
            let parsed;
            try {
                parsed = JSON.parse(rawText);
            } catch (e) {
                throw new Error('Neplatný JSON soubor.');
            }
            let rows;
            if (Array.isArray(parsed)) {
                rows = parsed;
            } else if (parsed && typeof parsed === 'object') {
                rows = [parsed];
            } else {
                rows = [{ hodnota: parsed }];
            }
            const ws = Array.isArray(rows[0])
                ? XLSX.utils.aoa_to_sheet(rows)
                : XLSX.utils.json_to_sheet(rows);
            workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, ws, 'Data');
        } else if (fileType === 'csv') {
            const csvText = await file.text();
            workbook = XLSX.read(csvText, { type: 'string' });
        } else {
            const arrayBuffer = await file.arrayBuffer();
            workbook = XLSX.read(arrayBuffer, { type: 'array' });
        }

        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        if (targetFormat === 'CSV') {
            const csv = XLSX.utils.sheet_to_csv(worksheet);
            return { blob: new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }), ext: 'csv' };
        } else if (targetFormat === 'JSON') {
            let jsonOut;
            if (workbook.SheetNames.length > 1) {
                jsonOut = {};
                workbook.SheetNames.forEach(name => {
                    jsonOut[name] = XLSX.utils.sheet_to_json(workbook.Sheets[name]);
                });
            } else {
                jsonOut = XLSX.utils.sheet_to_json(worksheet);
            }
            const jsonStr = JSON.stringify(jsonOut, null, 2);
            return { blob: new Blob([jsonStr], { type: 'application/json;charset=utf-8' }), ext: 'json' };
        } else if (targetFormat === 'XLSX') {
            const outArray = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
            return {
                blob: new Blob([outArray], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
                ext: 'xlsx'
            };
        } else if (targetFormat === 'HTML') {
            const tableHtml = XLSX.utils.sheet_to_html(worksheet);
            const styledHtml = `<!DOCTYPE html>
<html lang="cs">
<head>
    <meta charset="UTF-8">
    <title>${file.name}</title>
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 2rem; background: #f8fafc; color: #0f172a; }
        table { border-collapse: collapse; width: 100%; background: #ffffff; box-shadow: 0 1px 4px rgba(0,0,0,0.08); }
        th, td { border: 1px solid #cbd5e1; padding: 0.55rem 0.75rem; text-align: left; font-size: 0.9rem; }
        tr:first-child { background: #eef2ff; font-weight: 600; }
        tr:nth-child(even) { background: #f8fafc; }
    </style>
</head>
<body>${tableHtml}</body>
</html>`;
            return { blob: new Blob([styledHtml], { type: 'text/html;charset=utf-8' }), ext: 'html' };
        }

        throw new Error(`Formát ${targetFormat} není pro tabulky podporován.`);
    }

    // Markdown to clean HTML
    function convertMarkdownToHtml(mdText, filename) {
        let html = mdText
            .replace(/^### (.*$)/gim, '<h3>$1</h3>')
            .replace(/^## (.*$)/gim, '<h2>$1</h2>')
            .replace(/^# (.*$)/gim, '<h1>$1</h1>')
            .replace(/\*\*(.*)\*\*/gim, '<strong>$1</strong>')
            .replace(/\*(.*)\*/gim, '<em>$1</em>')
            .replace(/`([^`]+)`/gim, '<code>$1</code>')
            .replace(/^\s*-\s+(.*$)/gim, '<li>$1</li>')
            .replace(/\n/gim, '<br />');

        const fullHtml = `<!DOCTYPE html>
<html lang="cs">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${filename || 'Převedený dokument'}</title>
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; padding: 2.5rem; max-width: 800px; margin: 0 auto; color: #1e293b; background: #f8fafc; }
        h1, h2, h3 { color: #0f172a; margin-top: 1.5rem; }
        code { background: #e2e8f0; padding: 0.2rem 0.4rem; border-radius: 4px; font-size: 0.9em; }
        li { margin-left: 1.5rem; }
    </style>
</head>
<body>
${html}
</body>
</html>`;
        return new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
    }

    // Text to HTML
    function convertTextToHtml(text, filename) {
        const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br />');
        const html = `<!DOCTYPE html>
<html lang="cs">
<head>
    <meta charset="UTF-8">
    <title>${filename || 'Dokument'}</title>
    <style>body { font-family: monospace; line-height: 1.5; padding: 2rem; white-space: pre-wrap; }</style>
</head>
<body>${escaped}</body>
</html>`;
        return new Blob([html], { type: 'text/html;charset=utf-8' });
    }

    // Load local UTF-8 TTF font (Roboto) for full Czech diacritics in jsPDF
    async function loadCzechPdfFont(doc) {
        try {
            if (!cachedCzechFontBase64) {
                const resp = await fetch('libs/fonts/Roboto-Regular.ttf');
                if (!resp.ok) throw new Error('Font fetch failed');
                const buf = await resp.arrayBuffer();
                const bytes = new Uint8Array(buf);
                let binary = '';
                const chunkSize = 0x8000;
                for (let i = 0; i < bytes.length; i += chunkSize) {
                    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
                }
                cachedCzechFontBase64 = btoa(binary);
            }
            doc.addFileToVFS('Roboto-Regular.ttf', cachedCzechFontBase64);
            doc.addFont('Roboto-Regular.ttf', 'Roboto', 'normal');
            doc.setFont('Roboto', 'normal');
            return true;
        } catch (err) {
            console.warn('Nepodařilo se načíst český font pro PDF, používám výchozí:', err);
            return false;
        }
    }

    // Text / Markdown to PDF using jsPDF with full Czech diacritics & multi-page pagination
    async function convertTextToPdf(text, filename) {
        if (!window.jspdf || !window.jspdf.jsPDF) {
            throw new Error('Knihovna jsPDF se nenačetla.');
        }
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
        await loadCzechPdfFont(doc);
        doc.setFontSize(11);

        const marginX = 15;
        const marginTop = 18;
        const marginBottom = 18;
        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();
        const maxWidth = pageWidth - marginX * 2;
        const lineHeight = 5.6;

        const normalized = text.replace(/\r\n/g, '\n');
        const lines = doc.splitTextToSize(normalized, maxWidth);

        let y = marginTop;
        for (let i = 0; i < lines.length; i++) {
            if (y + lineHeight > pageHeight - marginBottom) {
                doc.addPage();
                y = marginTop;
            }
            doc.text(lines[i], marginX, y);
            y += lineHeight;
        }

        return doc.output('blob');
    }

    function showResult() {
        progressSection.classList.add('hidden');
        resultSection.classList.remove('hidden');
        resultSection.classList.add('fade-in');

        // Image Preview if converted to an image
        if (resultPreview) {
            if (['jpg', 'png', 'webp'].includes(outputExtension) && convertedBlob) {
                const previewUrl = URL.createObjectURL(convertedBlob);
                resultPreview.innerHTML = `<img src="${previewUrl}" alt="Náhled převedeného souboru" class="result-preview-image">`;
                resultPreview.classList.remove('hidden');
            } else {
                resultPreview.innerHTML = '';
                resultPreview.classList.add('hidden');
            }
        }

        // Details about conversion
        const originalSize = currentFiles.reduce((sum, f) => sum + f.size, 0);
        const newSize = convertedBlob.size;
        const isBatch = currentFiles.length > 1;
        const originalLabel = isBatch
            ? `${currentFiles.length} ${currentFiles.length < 5 ? 'soubory' : 'souborů'}`
            : currentFiles[0].name;
        let sizeDetails = '';

        const allImages = currentFiles.every(f => getNormalizedFileType(f) === 'image');
        if (['jpg', 'png', 'webp', 'zip'].includes(outputExtension) && allImages && originalSize > 0) {
            const savings = ((originalSize - newSize) / originalSize * 100).toFixed(1);
            const savingsText = savings > 0 
                ? `<span style="color:var(--success-color)">Ušetřeno: ${savings}%</span>` 
                : `<span style="color:#a855f7">Nová velikost: +${Math.abs(savings)}%</span>`;
            sizeDetails = `
                <div style="display:flex; justify-content:space-between; border-top:1px solid rgba(255,255,255,0.1); padding-top:0.5rem; margin-top:0.5rem;">
                    <span>Změna velikosti:</span>
                    <strong>${savingsText}</strong>
                </div>
            `;
        }

        resultInfo.innerHTML = `
            <div style="background:rgba(0,0,0,0.2); border-radius:8px; padding:1rem; margin-bottom:1.5rem; font-size:0.9rem; text-align: left;">
                <div style="display:flex; justify-content:space-between; gap:0.75rem; margin-bottom:0.5rem;">
                    <span style="color:var(--text-secondary)">${isBatch ? 'Původní soubory:' : 'Původní soubor:'}</span>
                    <strong style="word-break: break-all; text-align:right;" id="result-original-name"></strong>
                </div>
                <div style="display:flex; justify-content:space-between; gap:0.75rem; margin-bottom:0.5rem;">
                    <span style="color:var(--text-secondary)">Výsledek:</span>
                    <strong>.${outputExtension.toUpperCase()} (${formatBytes(newSize)})</strong>
                </div>
                ${sizeDetails}
            </div>
        `;
        document.getElementById('result-original-name').textContent = `${originalLabel} (${formatBytes(originalSize)})`;
        resultInfo.classList.remove('hidden');

        // Automatické uložení do historie (IndexedDB)
        const convertedFilename = outputFilename || `${getBaseName(originalLabel)}-converted.${outputExtension}`;
        addConversionToHistory({
            originalName: originalLabel,
            convertedFilename: convertedFilename,
            originalSize: originalSize,
            convertedSize: newSize,
            outputExtension: outputExtension,
            blob: convertedBlob,
            timestamp: Date.now()
        });

        // Zobrazit tlačítko "Sdílet soubor" pokud prohlížeč podporuje Web Share API se soubory
        if (btnShare) {
            try {
                const shareFile = new File([convertedBlob], convertedFilename, {
                    type: convertedBlob.type || 'application/octet-stream'
                });
                if (navigator.canShare && navigator.canShare({ files: [shareFile] })) {
                    btnShare.classList.remove('hidden');
                } else {
                    btnShare.classList.add('hidden');
                }
            } catch (e) {
                btnShare.classList.add('hidden');
            }
        }
    }

    function showError(message) {
        progressSection.classList.add('hidden');
        conversionOptions.classList.add('hidden');
        resultSection.classList.add('hidden');
        if (errorSection) {
            errorSection.classList.remove('hidden');
            errorSection.classList.add('fade-in');
            errorMessage.textContent = message;
        } else {
            alert(message);
        }
    }

    btnDownload.addEventListener('click', () => {
        if (!convertedBlob) return;
        const filename = outputFilename || `convertify-output.${outputExtension}`;

        const url = window.URL.createObjectURL(convertedBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
        }, 200);
    });

    if (btnShare) {
        btnShare.addEventListener('click', async () => {
            if (!convertedBlob) return;
            const filename = outputFilename || `convertify-output.${outputExtension}`;
            try {
                const file = new File([convertedBlob], filename, {
                    type: convertedBlob.type || 'application/octet-stream'
                });
                if (navigator.canShare && navigator.canShare({ files: [file] })) {
                    await navigator.share({
                        title: filename,
                        files: [file]
                    });
                }
            } catch (err) {
                if (err && err.name !== 'AbortError') {
                    showToast('Sdílení se nepodařilo, použijte prosím Stažení.');
                }
            }
        });
    }

    function resetToUpload() {
        conversionOptions.classList.add('hidden');
        resultSection.classList.add('hidden');
        if (errorSection) errorSection.classList.add('hidden');
        dropZone.classList.remove('hidden');
        dropZone.classList.add('fade-in');

        // Reset state
        revokeThumbUrls();
        currentFiles = [];
        currentPdfTotalPages = 0;
        imageRotationDeg = 0;
        updateRotationUI();
        if (imageResizeSelect) imageResizeSelect.value = 'original';
        if (imageCustomWidth) {
            imageCustomWidth.value = '';
            imageCustomWidth.classList.add('hidden');
        }
        if (imageEditSettings) imageEditSettings.classList.add('hidden');
        targetFormat = null;
        convertedBlob = null;
        outputExtension = '';
        outputFilename = '';
        appendModeOnFileInput = false;
        fileInput.value = '';
        if (pdfPagesInput) pdfPagesInput.value = '';
        if (pdfPagesSettings) pdfPagesSettings.classList.add('hidden');
        compressionSettings.classList.add('hidden');
        progressBar.style.width = '0%';
        progressText.textContent = '0%';
        if (resultPreview) {
            resultPreview.innerHTML = '';
            resultPreview.classList.add('hidden');
        }
        if (btnShare) btnShare.classList.add('hidden');
    }

    btnRestart.addEventListener('click', resetToUpload);
    if (btnErrorBack) btnErrorBack.addEventListener('click', resetToUpload);

    // ==========================================
    // HISTORIE PŘEVODŮ (IndexedDB)
    // ==========================================
    const DB_NAME = 'ConvertifyHistoryDB';
    const DB_VERSION = 1;
    const STORE_NAME = 'conversions';

    function openHistoryDB() {
        return new Promise((resolve, reject) => {
            if (!('indexedDB' in window)) {
                return reject(new Error('IndexedDB není v tomto prohlížeči podporována.'));
            }
            const request = indexedDB.open(DB_NAME, DB_VERSION);
            request.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains(STORE_NAME)) {
                    const store = db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
                    store.createIndex('timestamp', 'timestamp', { unique: false });
                }
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async function addConversionToHistory(record) {
        try {
            const db = await openHistoryDB();
            const tx = db.transaction(STORE_NAME, 'readwrite');
            const store = tx.objectStore(STORE_NAME);

            store.add(record);

            // Udržovat maximálně 25 nejnovějších převodů
            const index = store.index('timestamp');
            const getAllReq = index.getAll();
            getAllReq.onsuccess = () => {
                const items = getAllReq.result;
                if (items.length > 25) {
                    const toDelete = items.slice(0, items.length - 25);
                    toDelete.forEach(item => {
                        store.delete(item.id);
                    });
                }
            };

            tx.oncomplete = () => {
                loadHistory();
            };
        } catch (err) {
            console.warn('Uložení do historie se nezdařilo:', err);
        }
    }

    async function loadHistory() {
        try {
            const db = await openHistoryDB();
            const tx = db.transaction(STORE_NAME, 'readonly');
            const store = tx.objectStore(STORE_NAME);
            const request = store.getAll();

            request.onsuccess = () => {
                const items = (request.result || []).sort((a, b) => b.timestamp - a.timestamp);
                renderHistoryList(items);
                updateHistoryBadge(items.length);
            };
        } catch (err) {
            console.warn('Načtení historie selhalo:', err);
            renderHistoryList([]);
            updateHistoryBadge(0);
        }
    }

    function updateHistoryBadge(count) {
        if (!historyBadge) return;
        if (count > 0) {
            historyBadge.textContent = count > 99 ? '99+' : count;
            historyBadge.classList.remove('hidden');
        } else {
            historyBadge.classList.add('hidden');
        }

        if (btnClearHistory) {
            if (count > 0) {
                btnClearHistory.classList.remove('hidden');
            } else {
                btnClearHistory.classList.add('hidden');
            }
        }
    }

    function formatRelativeTime(timestamp) {
        const now = Date.now();
        const diffSec = Math.floor((now - timestamp) / 1000);

        if (diffSec < 60) return 'Před chvílí';
        const diffMin = Math.floor(diffSec / 60);
        if (diffMin < 60) return `Před ${diffMin} min`;

        const date = new Date(timestamp);
        const today = new Date();
        const isToday = date.toDateString() === today.toDateString();

        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');

        if (isToday) {
            return `Dnes v ${hours}:${minutes}`;
        }

        const day = date.getDate();
        const month = date.getMonth() + 1;
        return `${day}. ${month}. v ${hours}:${minutes}`;
    }

    function getFormatClass(ext) {
        const e = (ext || '').toLowerCase();
        if (e === 'pdf') return 'format-pdf';
        if (['jpg', 'jpeg', 'png', 'webp', 'svg', 'gif', 'bmp'].includes(e)) return 'format-image';
        if (['xlsx', 'xls', 'csv'].includes(e)) return 'format-xlsx';
        if (['docx', 'doc', 'txt', 'md'].includes(e)) return 'format-docx';
        if (e === 'zip') return 'format-zip';
        return '';
    }

    function renderHistoryList(items) {
        if (!historyList) return;

        if (!items || items.length === 0) {
            historyList.innerHTML = `
                <div class="history-empty">
                    <svg class="history-empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                        <circle cx="12" cy="12" r="10"></circle>
                        <polyline points="12 6 12 12 16 14"></polyline>
                    </svg>
                    <h4>Zatím žádná historie</h4>
                    <p>Převedené soubory se zde automaticky uloží pro vaše pozdější stažení.</p>
                </div>
            `;
            return;
        }

        historyList.innerHTML = items.map(item => {
            const formatClass = getFormatClass(item.outputExtension);
            const originalExt = (item.originalName.split('.').pop() || '').toUpperCase();
            const targetExt = (item.outputExtension || '').toUpperCase();

            let sizeChange = '';
            if (item.originalSize && item.convertedSize) {
                const savings = ((item.originalSize - item.convertedSize) / item.originalSize * 100).toFixed(0);
                if (savings > 0) {
                    sizeChange = ` • <span style="color:var(--success-color)">-${savings}%</span>`;
                }
            }

            return `
                <div class="history-card" data-id="${item.id}">
                    <div class="history-card-header">
                        <span class="history-badge-format ${formatClass}">
                            ${originalExt} &rarr; ${targetExt}
                        </span>
                        <span class="history-time">${formatRelativeTime(item.timestamp)}</span>
                    </div>
                    <div class="history-card-body">
                        <div class="history-filename" title="${item.convertedFilename}">
                            ${item.convertedFilename}
                        </div>
                        <div class="history-meta">
                            <span>${formatBytes(item.convertedSize)}</span>${sizeChange}
                        </div>
                    </div>
                    <div class="history-card-footer">
                        <button class="btn-history-download" data-id="${item.id}" type="button">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" stroke-linecap="round" stroke-linejoin="round"/>
                            </svg>
                            Stáhnout
                        </button>
                        <button class="btn-history-delete" data-id="${item.id}" title="Smazat záznam" type="button">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                                <polyline points="3 6 5 6 21 6"></polyline>
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                            </svg>
                        </button>
                    </div>
                </div>
            `;
        }).join('');

        // Listenery pro stažení a mazání
        historyList.querySelectorAll('.btn-history-download').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = Number(e.currentTarget.getAttribute('data-id'));
                downloadFromHistory(id);
            });
        });

        historyList.querySelectorAll('.btn-history-delete').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = Number(e.currentTarget.getAttribute('data-id'));
                deleteFromHistory(id);
            });
        });
    }

    async function downloadFromHistory(id) {
        try {
            const db = await openHistoryDB();
            const tx = db.transaction(STORE_NAME, 'readonly');
            const store = tx.objectStore(STORE_NAME);
            const req = store.get(id);

            req.onsuccess = () => {
                const item = req.result;
                if (!item || !item.blob) {
                    alert('Tento soubor již není v mezipaměti dostupný.');
                    return;
                }
                const url = window.URL.createObjectURL(item.blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = item.convertedFilename;
                document.body.appendChild(a);
                a.click();
                setTimeout(() => {
                    window.URL.revokeObjectURL(url);
                    document.body.removeChild(a);
                }, 200);
            };
        } catch (err) {
            console.error('Chyba při stahování z historie:', err);
        }
    }

    async function deleteFromHistory(id) {
        try {
            const db = await openHistoryDB();
            const tx = db.transaction(STORE_NAME, 'readwrite');
            const store = tx.objectStore(STORE_NAME);
            store.delete(id);
            tx.oncomplete = () => {
                loadHistory();
            };
        } catch (err) {
            console.error('Chyba při mazání z historie:', err);
        }
    }

    async function clearAllHistory() {
        if (!confirm('Opravdu chcete vymazat celou historii převodů?')) return;
        try {
            const db = await openHistoryDB();
            const tx = db.transaction(STORE_NAME, 'readwrite');
            const store = tx.objectStore(STORE_NAME);
            store.clear();
            tx.oncomplete = () => {
                loadHistory();
            };
        } catch (err) {
            console.error('Chyba při mazání veškeré historie:', err);
        }
    }

    function openDrawer() {
        if (!historyDrawerOverlay) return;
        historyDrawerOverlay.classList.remove('hidden');
        requestAnimationFrame(() => {
            historyDrawerOverlay.classList.add('active');
        });
        loadHistory();
    }

    function closeDrawer() {
        if (!historyDrawerOverlay) return;
        historyDrawerOverlay.classList.remove('active');
        setTimeout(() => {
            historyDrawerOverlay.classList.add('hidden');
        }, 300);
    }

    if (btnHistoryToggle) {
        btnHistoryToggle.addEventListener('click', openDrawer);
    }
    if (btnCloseDrawer) {
        btnCloseDrawer.addEventListener('click', closeDrawer);
    }
    if (historyDrawerOverlay) {
        historyDrawerOverlay.addEventListener('click', (e) => {
            if (e.target === historyDrawerOverlay) {
                closeDrawer();
            }
        });
    }
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && historyDrawerOverlay && historyDrawerOverlay.classList.contains('active')) {
            closeDrawer();
        }
    });
    if (btnClearHistory) {
        btnClearHistory.addEventListener('click', clearAllHistory);
    }

    // ==========================================
    // OCHRANA PROTI VÝPADKŮM A REŽIM OFFLINE
    // ==========================================
    if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('sw.js').catch(err => {
                console.warn('Service worker registrace:', err);
            });
        });
    }

    const statusIndicator = document.getElementById('status-indicator');
    const statusText = document.getElementById('status-text');

    async function checkServerConnection() {
        if (!window.location.protocol.startsWith('http')) {
            if (statusIndicator) statusIndicator.className = 'status-indicator online';
            if (statusText) statusText.textContent = 'Lokální režim (soubor)';
            return;
        }

        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 2000);
            const res = await fetch('/health?t=' + Date.now(), { signal: controller.signal, cache: 'no-store' });
            clearTimeout(timeoutId);

            if (res.ok) {
                if (statusIndicator) statusIndicator.className = 'status-indicator online';
                if (statusText) {
                    statusText.textContent = 'Server připojen';
                    statusText.style.color = 'var(--text-secondary)';
                }
            } else {
                throw new Error('Not ok');
            }
        } catch (e) {
            if (statusIndicator) statusIndicator.className = 'status-indicator offline';
            if (statusText) {
                statusText.textContent = 'Server se restartuje (převod stále funguje)';
                statusText.style.color = '#fbbf24';
            }
        }
    }

    setInterval(checkServerConnection, 8000);
    checkServerConnection();

    // ==========================================
    // PŘÍJEM SDÍLENÝCH SOUBORŮ (Share Target + Otevřít v Convertify)
    // ==========================================
    function consumeSharedFilesFromDB() {
        return new Promise((resolve) => {
            const req = indexedDB.open('ConvertifyShareDB', 1);
            req.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains('sharedFiles')) {
                    db.createObjectStore('sharedFiles', { autoIncrement: true });
                }
            };
            req.onsuccess = (e) => {
                const db = e.target.result;
                const tx = db.transaction('sharedFiles', 'readwrite');
                const store = tx.objectStore('sharedFiles');
                const getAll = store.getAll();
                getAll.onsuccess = () => {
                    const files = getAll.result || [];
                    store.clear();
                    tx.oncomplete = () => {
                        db.close();
                        resolve(files);
                    };
                };
                getAll.onerror = () => {
                    db.close();
                    resolve([]);
                };
            };
            req.onerror = () => resolve([]);
        });
    }

    // 1. Web Share Target API (Sdílet -> Convertify)
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('shared') === '1') {
        consumeSharedFilesFromDB().then((sharedFiles) => {
            if (sharedFiles.length > 0) {
                handleFiles(sharedFiles, false);
                showToast(
                    sharedFiles.length === 1
                        ? `Přijat sdílený soubor: ${sharedFiles[0].name}`
                        : `Přijato ${sharedFiles.length} sdílených souborů`
                );
            }
            const cleanUrl = window.location.pathname + window.location.hash;
            window.history.replaceState({}, document.title, cleanUrl);
        });
    }

    // 2. File Handling API (Pravé tlačítko -> Otevřít v Convertify / přetažení na ikonu)
    if ('launchQueue' in window && typeof window.launchQueue.setConsumer === 'function') {
        window.launchQueue.setConsumer(async (launchParams) => {
            if (!launchParams || !launchParams.files || launchParams.files.length === 0) return;
            try {
                const files = [];
                for (const handle of launchParams.files) {
                    if (handle && typeof handle.getFile === 'function') {
                        files.push(await handle.getFile());
                    }
                }
                if (files.length > 0) {
                    handleFiles(files, false);
                    showToast(
                        files.length === 1
                            ? `Otevřeno v Convertify: ${files[0].name}`
                            : `Otevřeno ${files.length} souborů v Convertify`
                    );
                }
            } catch (err) {
                console.warn('Chyba při otevírání souboru přes File Handling API:', err);
            }
        });
    }

    // Načíst historii při startu
    loadHistory();
});
