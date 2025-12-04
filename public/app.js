const form = document.getElementById('meetingForm');
const resultsCard = document.getElementById('results');
const errorCard = document.getElementById('error');
const slotsList = document.getElementById('slotsList');
const submitBtn = document.getElementById('submitBtn');
const btnText = submitBtn.querySelector('.btn-text');
const btnLoader = submitBtn.querySelector('.btn-loader');

function formatDate(dateString) {
    const date = new Date(dateString);
    const options = {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZoneName: 'short'
    };
    return date.toLocaleDateString('en-US', options);
}

function formatTime(dateString) {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
    });
}

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    // Hide previous results/errors
    resultsCard.style.display = 'none';
    errorCard.style.display = 'none';
    
    // Show loading state
    submitBtn.disabled = true;
    btnText.style.display = 'none';
    btnLoader.style.display = 'inline';
    
    const formData = {
        userEmail: document.getElementById('userEmail').value,
        fromEmail: document.getElementById('fromEmail').value,
        fromName: document.getElementById('fromName').value,
        emailSubject: document.getElementById('emailSubject').value,
        emailBody: document.getElementById('emailBody').value,
    };
    
    try {
        const response = await fetch('/api/suggest-times', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(formData),
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || data.message || 'Failed to get suggestions');
        }
        
        // Display results
        if (data.slots && data.slots.length > 0) {
            slotsList.innerHTML = '';
            data.slots.forEach((slot, index) => {
                const slotItem = document.createElement('div');
                slotItem.className = 'slot-item';
                slotItem.innerHTML = `
                    <div>
                        <div class="slot-time">${formatTime(slot.startsAt)} - ${formatTime(slot.endsAt)}</div>
                        <div class="slot-date">${formatDate(slot.startsAt)}</div>
                    </div>
                    <div style="font-size: 1.5rem;">${index === 0 ? '⭐' : '📅'}</div>
                `;
                slotsList.appendChild(slotItem);
            });
            resultsCard.style.display = 'block';
        } else {
            errorCard.style.display = 'block';
            document.getElementById('errorMessage').textContent = 
                'No available time slots found. Try adjusting your preferences or check your calendar.';
        }
    } catch (error) {
        errorCard.style.display = 'block';
        document.getElementById('errorMessage').textContent = error.message;
    } finally {
        // Reset button state
        submitBtn.disabled = false;
        btnText.style.display = 'inline';
        btnLoader.style.display = 'none';
    }
});

