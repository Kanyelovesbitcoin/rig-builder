# Rig Builder tiers: sources, dimensions, look and feel

Researched 2026-12-13. "Verified" means read on a primary or near-primary page this session. "Estimate" means my arithmetic or general industry knowledge, not read on a page. Memory ranges in tiers.json are contiguous: 4-16, 16-48, 48-192, 192-2,304, 2,304-20,736, 20,736-100,000,000 GB.

## 1. Laptop (MacBook Air 13 in M5, 16 GB unified, $1,099)

Sources
- 9to5mac, Engadget (M5 Air announced March 2026, 13 in starts at $1,099 with 16 GB and 512 GB SSD, up $100 from M4): https://9to5mac.com/2026/03/03/apple-announces-m5-macbook-air-with-2x-storage-n1-wireless-chip-1099-starting-price/ , https://www.engadget.com/computing/laptops/the-macbook-air-m5-starts-at-1099-up-100-from-the-m4-141612909.html
- Gizmodo noted RAM costs are pushing Apple prices up, so the price may drift.

3D dimensions (estimate, carried over from the M4 Air, not re-read for M5): 13.6 in model is about 304 x 215 x 11.3 mm, about 1.24 kg. Fanless aluminium unibody, thin keyboard deck, notch in the display, MagSafe on the left edge, hinge seam along the back.

Look: silver, midnight, starlight or sky blue anodised aluminium, black keyboard, no fan vents, no RGB, glowing Apple logo is not present on the Air.

Not verified: exact M5 Air weight and thickness, whether street price has moved since June 2026. Tier range covers 4 GB (old Windows laptop with integrated graphics) up to 16 GB.

## 2. Desktop (one RTX 5090 32 GB, $9,000 build, estimate)

Sources
- RTX 5090 price: GPU Poet, Wccftech, Guru3D, Digital Trends results for December 2026. Founders Edition MSRP $1,999, but Amazon US listings in early December were around $6,400 to $7,500 (ASUS TUF $7,199, ZOTAC Solid OC $7,499.99). https://gpupoet.com/gpu/learn/price/december-2026/nvidia-geforce-rtx-5090 , https://wccftech.com/geforce-rtx-5090-price-drops-by-up-to-14-9-in-a-single-month-amazon/
- 32 GB GDDR7 confirmed in retailer listings.

The $9,000 whole-build number is an estimate (card about $6,500 plus roughly $2,500 for CPU, board, 128 GB RAM, 1000 W PSU, case). 575 W board power and ~304 mm Founders length are from general knowledge, not read this session.

3D dimensions (estimate): mid tower ATX case about 230 W x 480 H x 470 D mm (range 210-240 W, 450-520 H, 450-520 D), roughly 12 to 16 kg loaded. RTX 5090 Founders Edition is a 2-slot, about 304 mm long, dual flow-through fan design; many partner cards are 3 to 3.5 slots and 330 to 360 mm.

Look: tempered glass side panel, GPU fans visible through the glass, ARGB fans on the front or top, motherboard and RAM heat spreaders, 12V-2x6 cable (often a white or orange mark where it can melt, which is a meme), vertical power button with LED.

## 3. Multi-GPU (4x RTX 5090, Threadripper PRO, 128 GB VRAM, $35,000 estimate)

Sources
- autonomous.ai 4x RTX 5090 128 GB workstation draft: parts are 4x RTX 5090, Threadripper PRO on WRX90, 96 GB RAM, 2x 10 GbE, 4,000 W PSU, 2,750 W total draw, open-frame cube 20 x 20 x 24 in, 66 lb. https://raw.githubusercontent.com/autonomous-ai/autonomous-computer/main/4x-5090/README.md
- promptquorum, popularai.org general notes on dual / quad 3090 builds: four 24 GB cards gives 96 GB, WRX90 board needed for lanes, 240 V and open frame at 8 cards. https://www.popularai.org/p/4x-8x-rtx-3090-server-local-ai-2026

Price: not listed by the source. $35,000 is my estimate: 4 x about $6,500 street price plus about $8,000 for platform, PSUs and frame. A classic quad 3090 or 4090 (96 GB) build would be much cheaper but I did not find a live price for used cards.

3D dimensions: open frame 508 x 508 x 610 mm (20 x 20 x 24 in), 30 kg (66 lb). Cards stacked on risers in a row or on two levels, fans pushing air across them, big PSU at one end. A traditional quad tower would be a full tower of about 250 x 550 x 550 mm with cards only 1 slot apart, which usually needs water blocks or blowers.

Look: bare metal frame, aluminium extrusion rails, PCIe riser cables (flat black ribbon), four big GPU fan faces, a thick bundle of power cables, often two PSUs and a power cord bound for a 240 V circuit. Fan base underneath.

Not verified: any real price, 240 V requirement for this particular build.

## 4. Server (NVIDIA DGX B200, 8 GPUs, 1,440 GB, ~$562,000)

Sources
- NVIDIA DGX B200 user guide (verified): 444 mm (17.5 in) H x 482.3 mm (19 in) W x 897.1 mm (35.3 in) D, 10U, 142.4 kg (313.9 lb) max, 14.3 kW max, six 3.3 kW PSUs in 5+1, 1,550 CFM airflow, 48,794 BTU/hr, 10 to 35 C, 1,440 GB total GPU memory (180 GB per GPU derived). https://docs.nvidia.com/dgx/dgxb200-user-guide/introduction-to-dgxb200.html
- NVIDIA DGX B300 page (verified): 2.1 TB GPU memory, about 14 kW, 10U, MGX rack ready, no price or weight. https://www.nvidia.com/en-eu/data-center/dgx-b300.md
- Price: no official list price. Reseller references are about $515,000 (2024) and a Broadberry listing of $562,154 in September 2026. B300 estimates range from $300,000 to $745,000 depending on source. Sources: gpusmith.com, gpuperhour.com, aibusinessweekly.net search results.

3D dimensions: 482.3 W x 444 H x 897 D mm. Fits a 19 in rail (inner width 450 mm). Sits at 10U. Rack ears at the front.

Look
- Front: mostly vented grille (honeycomb steel), gold or green accent on the DGX face plate (NVIDIA DGX uses gold bezel / black face), the panel carries a power button with green LED, an ID button with blue LED, an amber fault LED, and drive bays for NVMe on the front.
- Rear: GPU baseboard fans, six PSUs on the rear, rows of OSFP and ConnectX NICs, and 8 large rear fan modules. Fan wall of high-speed fans between the front and the GPU tray.
- Status LEDs: green flashing at 1 Hz on standby, 4 Hz during POST, solid when on (verified on the user guide).
- Cables: thick black power cords (C19/C20 style) x6 on the rear, orange or yellow fibre jumpers for InfiniBand/Ethernet on the NICs, a red or yellow LC cable is common.

HGX (the board inside) is the same 8-GPU board used by Dell, Supermicro and others in 4U to 10U chassis. DGX H100 / H200 is also 8U, 8 GPUs at 80 / 141 GB, about 10.2 kW (from NVIDIA H100 SuperPOD guide, not re-read this session).

Not verified: B300 weight and dimensions (not listed on the page, assumed to match B200), B200 selling price (reseller only).

## 5. Rack (4x DGX B200 in a 42U rack, 57 kW, $2.4M estimate)

Sources
- Power per rack: 4 x 14.3 kW = 57.2 kW (my arithmetic). The Register estimated about 60 kW per rack for four DGX B200 and called it the limit of an air-cooled rack. NVIDIA's H100 SuperPOD guide lists 40.8 kW for four DGX H100. https://www.theregister.com/2024/03/27/nvidia_blackwell_efficiency/ , https://docs.nvidia.com/dgx-superpod/design-guides/dgx-superpod-data-center-design-h100/latest/planning.html . NVIDIA's own B200 SuperPOD reference layout says "exceeds 25 kW" per rack, so the exact fill varies; many sites put only 2 per rack.
- Cost: 4 x $562,000 = about $2.25M plus about $150,000 for networking and rack (estimate).
- NVL72 liquid cooled rack: GB300 NVL72 is 72 Blackwell Ultra GPUs plus 36 Grace CPUs, 20 TB of HBM, 130 TB/s NVLink, fully liquid cooled (verified on NVIDIA page). Vera Rubin NVL72: 72 Rubin GPUs, 36 Vera CPUs, 288 GB HBM4 per GPU, 20.7 TB per rack (NVIDIA spec table, and Supermicro datasheet; described as eighteen 1U liquid cooled compute trays). https://www.nvidia.com/en-us/data-center/gb300-nvl72/ , https://www.nvidia.com/en-us/data-center/vera-rubin-nvl72.md , https://www.supermicro.com/datasheet/datasheet_Supermicro_NVIDIA_Vera_Rubin_NVL72.pdf
- Real rack power: Meta engineering blog 2026-10-19 (verified): GB200 NVL72 about 120 kW per two-rack pair, GB300 NVL72 about 135 kW per rack, Vera Rubin NVL72 over 170 kW per rack, about 1,400 W per GPU. https://engineering.fb.com/2026/10/19/data-center-engineering/inside-prometheus-meta-gigawatt-scale-supercluster/
- Vera Rubin status: NVIDIA said May 31, 2026 at GTC Taipei that it was in full production, with shipments "this fall"; reports in August 2026 say first systems are going to CoreWeave, OpenAI and others. https://nvidianews.nvidia.com/news/vera-rubin-full-production-agentic-ai-factory . I found no December 2026 status.

42U rack dimensions (typical, estimate; Vertiv and Lenovo pages gave 600 mm width and 1,200 mm deep as the industry standard footprint): about 600 W x 1,200 D x 2,000 H mm external, 42U x 44.45 mm = 1,867 mm of mounting space, 19 in rail. A fully loaded air cooled DGX rack is about 4 x 142 kg + rack, about 700 kg. NVL72 racks are often 600 W x 1,068 D x 2,236 H mm (OCP style, estimate) and about 1.36 t (secondary source, unverified).

Layout in the 3D model: 4 servers of 10U = 40U, leaving 2U for a PDU or switch. In practice the rack also holds a top of rack switch.

Look: black steel cabinet with a perforated front door, 8 to 10 horizontal drawers each with a vented grille, rear doors with PDU strips (vertical, usually 2 per side, with red / blue / green outlet LEDs), thick power whips overhead, a bundle of orange or aqua OM4 / OS2 fibre cables, and sometimes a rear door heat exchanger with water hoses. NVL72: a copper cartridge NVLink spine down the back (the "backplane" of copper cable), blue quick disconnect water couplings, a vertical bus bar for power.

Not verified: NVL72 weight, exact Vera Rubin rack kW from NVIDIA (Meta says over 170 kW).

## 6. Data center (xAI Colossus 2, Memphis; $47.2B; 1,246 MW)

Sources
- Epoch AI directory, Colossus 2 (verified, updated 2026-11-27): operational, owned by SpaceXAI, users Anthropic, Cursor, SpaceXAI, Reflection. B200 and B300 chips estimated, about 110,000 GB200 in the first cluster, 110,000 GB300 in the second, 220,000 more GB300 planned. Current IT power 1,246 MW, projected 1,776 MW, capital cost $47.2B, 148 air cooled chillers (281.2 MW), 358 cooling units total, on site natural gas turbines (nine Solar Titan 350 and 17 ProEnergy 6000 permanent). 1,475k H100 equivalents. https://epoch.ai/data/ai-data-centers/directory/colossus-2
- Epoch AI top list (verified, updated 2026-12-11): Colossus 2 1,246 MW, Amazon New Carlisle 1,037 MW (Trainium), OpenAI Stargate Abilene 824 MW, Meta Prometheus 676 MW, Microsoft Fairwater Atlanta 636 MW. The database covers 101 sites and 16.3 GW. https://epoch.ai/data/ai-data-centers
- Stargate Abilene (verified on Epoch, updated 2026-11-01): 8 buildings, 824 MW IT, 640 air cooled chillers (1,125 MW), about 1,019k H100 equivalents, Oracle owned for OpenAI. https://epoch.ai/data/ai-data-centers/directory/openai-stargate-abilene
- Meta Prometheus, New Albany, Ohio (verified on Meta blog): hundreds of thousands of GPUs today, heading for about 1 million, 72 GPUs per NVL72, up to 20,736 GPUs per building fabric. Meta does not publish a megawatt figure in that post. https://engineering.fb.com/2026/10/19/data-center-engineering/inside-prometheus-meta-gigawatt-scale-supercluster/
- xAI Colossus 1: 200,000 GPUs in 2025 (HPCwire and others), built in 122 days then doubled in 92 days, 150 MW grid connection. https://www.hpcwire.com/2025/05/13/colossus-ai-hits-200000-gpus-as-musk-ramps-up-ai-ambitions/

Disputed or not verified
- Tom's Hardware reported satellite imagery suggested Colossus 2 was nowhere near 1 GW, with 350 MW of cooling; Epoch's 281 MW chiller figure is the same kind of data. The 1,246 MW number is Epoch's estimate of IT power, not a measured meter reading.
- Exact GPU counts for Colossus 2, Prometheus and Abilene. Only H100 equivalents or company statements are available. The fact "about a million homes" is my arithmetic (1,246 MW divided by about 1.2 kW average US home).
- 100,000,000 GB (100 PB) upper bound for memoryMaxGB is my own ceiling for scale, roughly 500,000 modern GPUs.

In tiers.json the datacenter tier reuses the 8-GPU, 4-servers-per-rack, 57 kW layout because that is what the 3D model draws. Real halls above use liquid cooled NVL72 racks at 120 to 170 kW.

Hall layout (typical, estimate, I did not find a page that confirmed spacing):
- Racks in long rows, front to front, with a cold aisle about 1.2 m wide between two rows and a hot aisle about 1.2 to 1.8 m behind them.
- Typical row is 10 to 20 racks (up to 30 in big AI halls). A "data hall" holds 20 to 40 rows, and one Abilene style building holds many halls (about 100 MW per building for Abilene).
- Hot or cold aisle containment: clear panels and doors on the end of the aisle and a roof over it. For liquid cooled racks, no containment is needed on the hot side.
- Overhead cable trays (wire basket, one for power and one for fibre), raised floor or slab, overhead busway (power rails with tap boxes in orange or red), chilled water pipes in blue (supply) and red (return) or white insulated, large Coolant Distribution Units (CDUs) at the end of rows.
- Outside: rows of air cooled chillers (Abilene has 640, Colossus 2 has 148), gas turbines, batteries (Tesla Megapack at Colossus 1), substations and transformers.
- Floor: grey epoxy slab or white raised tiles; lighting is bright white and the rack LEDs are green, with some amber.

Cost: Epoch's $47.2B is current capital cost estimate (data center plus chips).
