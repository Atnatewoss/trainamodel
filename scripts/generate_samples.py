#!/usr/bin/env python3
"""Generate sample datasets for TAM."""

import csv
import random
import os
import math

random.seed(42)


def generate_fruits(output_dir: str):
    """Classification: classify fruits by size, weight, and color."""
    os.makedirs(output_dir, exist_ok=True)

    fruits = {
        "apple": {"size": (6, 9), "weight": (150, 220), "color_score": (0.7, 1.0)},
        "banana": {"size": (15, 25), "weight": (100, 150), "color_score": (0.8, 1.0)},
        "orange": {"size": (6, 8), "weight": (130, 180), "color_score": (0.9, 1.0)},
        "grape": {"size": (1, 2), "weight": (3, 6), "color_score": (0.2, 0.5)},
        "watermelon": {"size": (20, 35), "weight": (3000, 5000), "color_score": (0.3, 0.7)},
    }

    with open(os.path.join(output_dir, "fruits.csv"), "w", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["size_cm", "weight_g", "color_score", "label"])

        for _ in range(500):
            label = random.choice(list(fruits.keys()))
            params = fruits[label]
            size = round(random.uniform(*params["size"]), 1)
            weight = round(random.uniform(*params["weight"]), 1)
            color = round(random.uniform(*params["color_score"]), 2)
            writer.writerow([size, weight, color, label])

    print(f"  Created: {output_dir}/fruits.csv (500 rows, 5 classes)")


def generate_house_prices(output_dir: str):
    """Regression: predict house price from features."""
    os.makedirs(output_dir, exist_ok=True)

    with open(os.path.join(output_dir, "houses.csv"), "w", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["sqft", "bedrooms", "bathrooms", "age_years", "garage", "price"])

        for _ in range(1000):
            sqft = random.randint(600, 4500)
            bedrooms = random.randint(1, 6)
            bathrooms = random.randint(1, 4)
            age = random.randint(0, 80)
            garage = random.choice([0, 1, 2, 3])

            price = (
                sqft * random.uniform(150, 250)
                + bedrooms * random.uniform(5000, 15000)
                + bathrooms * random.uniform(3000, 10000)
                - age * random.uniform(500, 2000)
                + garage * random.uniform(10000, 30000)
                + random.gauss(0, 20000)
            )
            price = max(50000, round(price, -3))

            writer.writerow([sqft, bedrooms, bathrooms, age, garage, price])

    print(f"  Created: {output_dir}/houses.csv (1000 rows, regression)")


def generate_weather(output_dir: str):
    """Time series / classification: predict if it will rain."""
    os.makedirs(output_dir, exist_ok=True)

    with open(os.path.join(output_dir, "weather.csv"), "w", newline="") as f:
        writer = csv.writer(f)
        writer.writerow([
            "temperature_c", "humidity_pct", "wind_speed_kmh",
            "pressure_hpa", "cloud_cover_pct", "will_rain"
        ])

        for _ in range(800):
            temp = round(random.uniform(-5, 40), 1)
            humidity = round(random.uniform(10, 100), 1)
            wind = round(random.uniform(0, 60), 1)
            pressure = round(random.uniform(990, 1040), 1)
            clouds = round(random.uniform(0, 100), 1)

            rain_chance = (
                humidity * 0.3
                + clouds * 0.3
                + (1040 - pressure) * 0.2
                + wind * 0.1
                - temp * 0.05
            )
            will_rain = 1 if rain_chance > 35 + random.gauss(0, 5) else 0

            writer.writerow([temp, humidity, wind, pressure, clouds, will_rain])

    print(f"  Created: {output_dir}/weather.csv (800 rows, classification)")


def generate_student_scores(output_dir: str):
    """Regression: predict exam score from study habits."""
    os.makedirs(output_dir, exist_ok=True)

    with open(os.path.join(output_dir, "students.csv"), "w", newline="") as f:
        writer = csv.writer(f)
        writer.writerow([
            "study_hours", "sleep_hours", "attendance_pct",
            "prev_score", "tutor", "score"
        ])

        for _ in range(600):
            study = round(random.uniform(0, 12), 1)
            sleep = round(random.uniform(4, 10), 1)
            attendance = round(random.uniform(40, 100), 1)
            prev = round(random.uniform(30, 100), 1)
            tutor = random.choice([0, 1])

            score = (
                study * 4
                + sleep * 2
                + attendance * 0.3
                + prev * 0.4
                + tutor * 8
                + random.gauss(0, 5)
            )
            score = round(max(0, min(100, score)), 1)

            writer.writerow([study, sleep, attendance, prev, tutor, score])

    print(f"  Created: {output_dir}/students.csv (600 rows, regression)")


def generate_spam_detection(output_dir: str):
    """Text classification: spam vs ham messages."""
    os.makedirs(output_dir, exist_ok=True)

    spam_templates = [
        "WINNER!! You've been selected for a {} prize. Call {} to claim now!",
        "FREE {} today! Text {} to receive your reward",
        "Congratulations! You won a {}. Click {} to collect",
        "URGENT: Your {} expires in 24 hours. Call {} immediately",
        "You have been chosen for a {} offer. Reply YES to {}",
        "Act NOW! Free {} for first 100 callers at {}",
        "Gift card worth {} waiting at {}. Claim before midnight!",
        "You're a winner! {} prize at {}. Call now!",
    ]

    ham_templates = [
        "Hey, are you coming to the {} later?",
        "Can you pick up {} on your way home?",
        "Meeting at {} tomorrow, don't forget",
        "Thanks for the {}, it was really helpful",
        "Did you see the {} game last night?",
        "I'll be there at {}, see you then",
        "Just finished {} and it was great",
        "Can we meet around {}?",
        "Happy birthday! Hope you have a great {}",
        "Running late, will be there in {} minutes",
    ]

    spam_words = ["cash", "prize", "reward", "iPhone", "vacation", "bonus"]
    ham_words = ["coffee", "meeting", "project", "dinner", "movie", "gym"]

    with open(os.path.join(output_dir, "spam.csv"), "w", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["message", "label"])

        for _ in range(400):
            if random.random() < 0.3:
                template = random.choice(spam_templates)
                msg = template.format(
                    random.choice(spam_words),
                    f"0{random.randint(100000000, 999999999)}"
                )
                label = "spam"
            else:
                template = random.choice(ham_templates)
                msg = template.format(random.choice(ham_words))
                label = "ham"

            writer.writerow([msg, label])

    print(f"  Created: {output_dir}/spam.csv (400 rows, text classification)")


if __name__ == "__main__":
    output_dir = os.path.join(os.path.dirname(__file__), "datasets")
    print("Generating sample datasets...\n")

    generate_fruits(output_dir)
    generate_house_prices(output_dir)
    generate_weather(output_dir)
    generate_student_scores(output_dir)
    generate_spam_detection(output_dir)

    print(f"\nAll datasets saved to: {output_dir}/")
    print("Usage:")
    print("  from src.dataset import Dataset")
    print("  ds = Dataset('datasets/fruits.csv').load()")
    print("  print(ds)")
