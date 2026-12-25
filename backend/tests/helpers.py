from decimal import Decimal

from app.models import Category, Spot


def make_spot(number: str, category: Category, **fields) -> Spot:
    values = {
        "name": f"Spot {number}",
        "tagline": "A test spot",
        "description": "Only used in tests.",
        "latitude": Decimal("32.842000"),
        "longitude": Decimal("-96.783000"),
        "icon": "dome",
    }
    return Spot(number=number, category=category, **values | fields)
