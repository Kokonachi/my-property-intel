"""CLIP labels shared by mudah_screen.py and mudah2_review.py."""
LABS = ["a photograph of the exterior facade of a residential condominium or apartment tower",
        "an aerial or distant photograph of an apartment building or housing estate",
        "the street-facing exterior of a terrace house or landed home",
        "a condominium swimming pool or garden with the building behind it",
        "the interior of a room, bedroom, living room, kitchen or empty unit",
        "a bathroom or toilet", "an architectural floor plan or unit layout diagram",
        "a marketing poster or advert with lots of text", "a close-up of furniture, a door, a wall or a ceiling fan",
        "a car park, lift lobby, corridor or staircase"]
KIND = ["facade", "aerial", "landed", "pool"] + ["other"] * 6
