/**
 * Shared Activity Edit/Delete Modal
 * Used by both Overview and Log Progress pages.
 *
 * Usage:
 *   activityModal.open(activity, onSaved, onDeleted)
 *     onSaved(updatedActivity)   � called after successful PATCH
 *     onDeleted(id)              � called after successful DELETE
 */

const activityModal = (() => {
    let _onSaved   = null;
    let _onDeleted = null;
    let _activity  = null;

    function open(activity, onSaved, onDeleted) {
        _activity  = activity;
        _onSaved   = onSaved;
        _onDeleted = onDeleted;
        _render();
    }

    function close() {
        const el = document.getElementById('act-modal-backdrop');
        if (el) el.remove();
        document.body.style.overflow = '';
    }

    function _render() {
        // Remove any existing modal
        close();

        // Legacy lawn bowls rows are stored as 'hike' + 'Lawn Bowls' note;
        // treat them as bowling in the modal so editing offers the right tile.
        const raw = _activity;
        const isLegacyBowling = raw.activity_type === 'hike' &&
            typeof raw.notes === 'string' && raw.notes.includes('Lawn Bowls');
        const a = isLegacyBowling ? { ...raw, activity_type: 'bowling' } : raw;
        const types   = ['walk','hike','pilates','cycle','dance','sauna','bowling'];
        const typeLabel = t => t === 'bowling' ? 'Lawn Bowls' : t.charAt(0).toUpperCase() + t.slice(1);
        const typeTiles = types.map(t => `
            <button type="button" class="lp-type-tile${a.activity_type === t ? ' lp-selected' : ''}" data-type="${t}">
                <span class="lp-tile-icon lp-dot-${t}"></span>
                <span>${typeLabel(t)}</span>
            </button>
        `).join('');

        const isPilates = a.activity_type === 'pilates';

        const backdrop = document.createElement('div');
        backdrop.id    = 'act-modal-backdrop';
        backdrop.className = 'amod-backdrop';
        backdrop.innerHTML = `
            <div class="amod-box" role="dialog" aria-modal="true" aria-label="Edit activity">
                <div class="amod-header">
                    <h3>Edit activity</h3>
                    <button class="amod-close" aria-label="Close">&times;</button>
                </div>

                <div class="amod-body">
                    <!-- Inline error banner -->
                    <div id="amod-error-banner" class="log-error-banner" hidden>
                        <span class="log-error-icon">⚠️</span>
                        <div class="log-error-body">
                            <div class="log-error-title" id="amod-error-title"></div>
                            <div class="log-error-detail" id="amod-error-detail"></div>
                        </div>
                        <button class="log-error-dismiss" id="amod-error-dismiss" aria-label="Dismiss error">✕</button>
                    </div>

                    <div class="lp-field-label">Activity type</div>
                    <div class="lp-type-grid amod-type-grid" id="amod-type-grid">${typeTiles}</div>

                    <div class="lp-field-label" style="margin-top:var(--spacing-md)">Date</div>
                    <input type="date" id="amod-date" class="lp-date-input" value="${a.activity_date}">

                    <div class="amod-numbers" id="amod-numbers" style="margin-top:var(--spacing-md);${isPilates ? 'display:none' : ''}">
                        <div class="lp-numbers-row">
                            <div class="lp-number-box">
                                <div class="lp-field-label">Distance</div>
                                <div class="lp-number-input-wrap">
                                    <input type="number" id="amod-distance" class="lp-number-input" min="0" step="0.1" value="${a.distance_km || ''}">
                                    <span class="lp-number-unit">km</span>
                                </div>
                            </div>
                            <div class="lp-number-box">
                                <div class="lp-field-label">Elevation</div>
                                <div class="lp-number-input-wrap">
                                    <input type="number" id="amod-elevation" class="lp-number-input" min="0" value="${a.elevation_gain_m || ''}">
                                    <span class="lp-number-unit">m</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="lp-numbers-row" style="margin-top:var(--spacing-md)">
                        <div class="lp-number-box">
                            <div class="lp-field-label">Duration</div>
                            <div class="lp-number-input-wrap">
                                <input type="number" id="amod-duration" class="lp-number-input" min="1" value="${a.duration_min || ''}">
                                <span class="lp-number-unit">min</span>
                            </div>
                        </div>
                    </div>

                    <div class="lp-field-label" style="margin-top:var(--spacing-md)">Tags</div>
                    <div class="lp-toggle-row">
                        <button type="button" class="lp-toggle${a.wore_camino_boots ? ' lp-toggle-on' : ''}" id="amod-boots">Boots</button>
                        <button type="button" class="lp-toggle${a.stretched_after   ? ' lp-toggle-on' : ''}" id="amod-stretch">Stretched</button>
                        <button type="button" class="lp-toggle${a.conversation_test ? ' lp-toggle-on' : ''}" id="amod-conv" title="Could you hold a conversation comfortably throughout?">Conversation test</button>
                    </div>
                    <div id="amod-walk-tags" class="lp-toggle-row" style="${(a.activity_type === 'walk' || a.activity_type === 'hike') ? '' : 'display:none'}">
                        <button type="button" class="lp-toggle${a.is_hill_walk      ? ' lp-toggle-on' : ''}" id="amod-hill" title="Hill or varied-terrain walk">Hill walk</button>
                        <button type="button" class="lp-toggle${a.is_full_gear_walk ? ' lp-toggle-on' : ''}" id="amod-gear" title="Carrying full Camino pack">Full gear</button>
                    </div>

                    <div class="lp-field-label" style="margin-top:var(--spacing-md)">Notes <span class="lp-optional">(optional)</span></div>
                    <textarea id="amod-notes" class="lp-notes" rows="2">${a.notes || ''}</textarea>
                </div>

                <div class="amod-footer">
                    <button class="amod-delete-btn" id="amod-delete">Delete</button>
                    <div class="amod-footer-right">
                        <button class="amod-cancel-btn" id="amod-cancel">Cancel</button>
                        <button class="amod-save-btn" id="amod-save">Save changes</button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);
        document.body.style.overflow = 'hidden';

        // Error banner helpers
        function showModalError(title, detail) {
            const banner = document.getElementById('amod-error-banner');
            if (!banner) return;
            document.getElementById('amod-error-title').textContent  = title;
            document.getElementById('amod-error-detail').textContent = detail;
            banner.removeAttribute('hidden');
        }

        function hideModalError() {
            const banner = document.getElementById('amod-error-banner');
            if (banner) banner.setAttribute('hidden', '');
        }

        function _mapModalError(err) {
            const msg = (err && err.message) ? err.message.toLowerCase() : '';
            if (msg.includes('unauthorized') || msg.includes('401')) {
                return { title: 'Session expired', detail: 'Refresh the page and select your name again.' };
            }
            if (msg.includes('500') || msg.includes('network') || msg.includes('failed to fetch')) {
                return { title: 'Couldn\'t reach the server', detail: 'Check your connection and try again.' };
            }
            if (msg.includes('400') || msg.includes('validation')) {
                return { title: 'Something doesn\'t look right', detail: 'Check your distance and duration and try again.' };
            }
            if (msg.includes('not found') || msg.includes('404')) {
                return { title: 'Activity not found', detail: 'This activity may have already been deleted.' };
            }
            return { title: 'Could not complete action', detail: err.message || 'An unexpected error occurred. Please try again.' };
        }

        // Close on backdrop click
        backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });
        document.getElementById('amod-cancel').addEventListener('click', close);
        backdrop.querySelector('.amod-close').addEventListener('click', close);
        document.getElementById('amod-error-dismiss').addEventListener('click', hideModalError);

        // Type tile selection + show/hide distance fields
        let selectedType = a.activity_type;
        document.getElementById('amod-type-grid').addEventListener('click', e => {
            const tile = e.target.closest('.lp-type-tile');
            if (!tile) return;
            document.querySelectorAll('#amod-type-grid .lp-type-tile').forEach(t => t.classList.remove('lp-selected'));
            tile.classList.add('lp-selected');
            selectedType = tile.dataset.type;
            document.getElementById('amod-numbers').style.display = (selectedType === 'pilates' || selectedType === 'sauna') ? 'none' : '';
            document.getElementById('amod-walk-tags').style.display = (selectedType === 'walk' || selectedType === 'hike') ? '' : 'none';
        });

        // Toggle pills
        ['amod-boots','amod-stretch','amod-conv','amod-hill','amod-gear'].forEach(id => {
            document.getElementById(id).addEventListener('click', function() {
                this.classList.toggle('lp-toggle-on');
            });
        });

        // Save
        document.getElementById('amod-save').addEventListener('click', async () => {
            const btn = document.getElementById('amod-save');
            btn.disabled = true;
            btn.textContent = 'Saving...';
            try {
                const isPil = selectedType === 'pilates' || selectedType === 'sauna';
                const isWalk = selectedType === 'walk' || selectedType === 'hike';
                // Drop the legacy 'Lawn Bowls' type-marker note when the row is
                // now typed directly as bowling.
                const notesVal = document.getElementById('amod-notes').value.trim();
                const notes = (selectedType === 'bowling' && notesVal === 'Lawn Bowls')
                    ? null
                    : (notesVal || null);
                const updates = {
                    activity_type:     selectedType,
                    activity_date:     document.getElementById('amod-date').value,
                    duration_min:      parseInt(document.getElementById('amod-duration').value) || null,
                    wore_camino_boots: document.getElementById('amod-boots').classList.contains('lp-toggle-on'),
                    stretched_after:   document.getElementById('amod-stretch').classList.contains('lp-toggle-on'),
                    conversation_test: document.getElementById('amod-conv').classList.contains('lp-toggle-on'),
                    is_hill_walk:      isWalk && document.getElementById('amod-hill').classList.contains('lp-toggle-on'),
                    is_full_gear_walk: isWalk && document.getElementById('amod-gear').classList.contains('lp-toggle-on'),
                    notes:             notes,
                    distance_km:       isPil ? null : (parseFloat(document.getElementById('amod-distance').value) || null),
                    elevation_gain_m:  isPil ? null : (parseInt(document.getElementById('amod-elevation').value)  || null),
                };
                const updated = await api.updateActivity(_activity.id, updates);
                close();
                if (_onSaved) _onSaved({ ..._activity, ...updates, id: _activity.id });
            } catch (err) {
                console.error('Update error:', err);
                btn.disabled = false;
                btn.textContent = 'Save changes';
                const mapped = _mapModalError(err);
                showModalError(mapped.title, mapped.detail);
            }
        });

        // Delete
        document.getElementById('amod-delete').addEventListener('click', async () => {
            if (!confirm('Delete this activity? This cannot be undone.')) return;
            const btn = document.getElementById('amod-delete');
            btn.disabled = true;
            btn.textContent = 'Deleting...';
            try {
                await api.deleteActivity(_activity.id);
                close();
                if (_onDeleted) _onDeleted(_activity.id);
            } catch (err) {
                console.error('Delete error:', err);
                btn.disabled = false;
                btn.textContent = 'Delete';
                const mapped = _mapModalError(err);
                showModalError(mapped.title, mapped.detail);
            }
        });
    }

    return { open, close };
})();