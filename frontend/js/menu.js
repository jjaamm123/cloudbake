document.addEventListener('DOMContentLoaded', () => {
    const filterBtns = document.querySelectorAll('.filter-btn');
    const menuItems = document.querySelectorAll('.menu-item');
    const searchInput = document.getElementById('menu-search');

    // 1. Filter by Category Button
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            // Remove 'active' class from all buttons, add to the clicked one
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            // Get the current active filter and search text
            const filterValue = btn.getAttribute('data-filter');
            filterAndSearchItems(filterValue, searchInput ? searchInput.value : '');
        });
    });

    // 2. Filter by Search Bar
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            const activeBtn = document.querySelector('.filter-btn.active');
            const filterValue = activeBtn ? activeBtn.getAttribute('data-filter') : 'all';
            
            filterAndSearchItems(filterValue, e.target.value);
        });
    }

    // 3. The Master Filter Function
    function filterAndSearchItems(category, searchText) {
        const query = searchText ? searchText.toLowerCase().trim() : '';

        menuItems.forEach(item => {
            const itemCategory = item.getAttribute('data-category');
            const itemName = item.querySelector('h3').textContent.toLowerCase();
            const itemDesc = item.querySelector('p').textContent.toLowerCase();

            // Check if it matches the button category
            const matchesCategory = (category === 'all' || itemCategory === category);
            // Check if it matches the search text
            const matchesSearch = (itemName.includes(query) || itemDesc.includes(query));

            // If it matches BOTH, show it. Otherwise, hide it.
            if (matchesCategory && matchesSearch) {
                // By leaving this empty, it automatically falls back to your CSS grid rules!
                item.style.display = ''; 
            } else {
                item.style.display = 'none';
            }
        });
    }
});