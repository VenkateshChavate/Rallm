from pymongo import MongoClient

uri = "mongodb+srv://testuser:Test123456@zlovur.6gpuskv.mongodb.net/?retryWrites=true&w=majority"

client = MongoClient(uri, serverSelectionTimeoutMS=10000)

print(client.admin.command("ping"))
print("Connected successfully")